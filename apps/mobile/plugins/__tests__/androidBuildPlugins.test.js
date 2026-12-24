/**
 * Unit tests for the native build config plugins (pure helpers; no prebuild needed).
 * @jest-environment node
 */
/* global describe, it, expect */
const { resolveGradleProperties, parseAbis, setProperty } = require('../withAndroidGradleProperties');
const { applyReleaseSigning, TAG_BEGIN, TAG_END } = require('../withAndroidReleaseSigning');
const { removeJitpack } = require('../withAndroidRepositoryHardening');
const { applyBundleEnvInputs } = require('../withAndroidBundleEnvInputs');

const APP_GRADLE = `
def projectRoot = rootDir.getAbsoluteFile().getParentFile().getAbsolutePath()
android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
        }
    }
}
`;

describe('withAndroidGradleProperties', () => {
  it('defaults to arm64-v8a + armeabi-v7a, hermes and a 6 GB Gradle heap', () => {
    const props = resolveGradleProperties({}, {});
    expect(props.reactNativeArchitectures).toBe('arm64-v8a,armeabi-v7a');
    expect(props.hermesEnabled).toBe('true');
    expect(props['org.gradle.jvmargs']).toMatch(/-Xmx6g/);
    expect(props['org.gradle.caching']).toBe('true');
    expect(props).not.toHaveProperty('newArchEnabled');
  });

  it('lets ECX_ANDROID_ABIS / ECX_GRADLE_JVMARGS override options', () => {
    const props = resolveGradleProperties(
      { abis: ['x86'] },
      { ECX_ANDROID_ABIS: 'arm64-v8a, x86_64', ECX_GRADLE_JVMARGS: '-Xmx4g' },
    );
    expect(props.reactNativeArchitectures).toBe('arm64-v8a,x86_64');
    expect(props['org.gradle.jvmargs']).toBe('-Xmx4g');
  });

  it('rejects unknown ABIs and de-duplicates', () => {
    expect(() => parseAbis('arm64,mips')).toThrow(/Unsupported ABI/);
    expect(parseAbis('arm64-v8a,arm64-v8a')).toEqual(['arm64-v8a']);
  });

  it('replaces existing properties in place instead of duplicating them', () => {
    const items = [
      { type: 'comment', value: 'x' },
      { type: 'property', key: 'hermesEnabled', value: 'false' },
    ];
    setProperty(items, 'hermesEnabled', 'true');
    setProperty(items, 'newKey', '1');
    expect(items).toEqual([
      { type: 'comment', value: 'x' },
      { type: 'property', key: 'hermesEnabled', value: 'true' },
      { type: 'property', key: 'newKey', value: '1' },
    ]);
  });
});

describe('withAndroidReleaseSigning', () => {
  it('appends exactly one managed block and is idempotent', () => {
    const once = applyReleaseSigning(APP_GRADLE);
    const twice = applyReleaseSigning(once);
    expect(twice).toBe(once);
    expect(once.split(TAG_BEGIN)).toHaveLength(2);
    expect(once).toContain(TAG_END);
    expect(once).toContain("'ECX_UPLOAD_STORE_FILE'");
    expect(once).toContain('PREVIEW SIGNING');
  });

  it('never embeds credential values in the generated Gradle file', () => {
    process.env.ECX_UPLOAD_STORE_PASSWORD = 'super-secret-value';
    try {
      expect(applyReleaseSigning(APP_GRADLE)).not.toContain('super-secret-value');
    } finally {
      delete process.env.ECX_UPLOAD_STORE_PASSWORD;
    }
  });

  it('fails loudly if the Expo template no longer matches expectations', () => {
    expect(() => applyReleaseSigning('android {}')).toThrow(/projectRoot/);
  });
});

describe('withAndroidRepositoryHardening', () => {
  it('removes the JitPack repository but keeps google() and mavenCentral()', () => {
    const src = `allprojects {\n  repositories {\n    google()\n    mavenCentral()\n    maven { url 'https://www.jitpack.io' }\n  }\n}\n`;
    const out = removeJitpack(src);
    expect(out).not.toMatch(/jitpack/);
    expect(out).toContain('google()');
    expect(out).toContain('mavenCentral()');
  });
});

describe('withAndroidBundleEnvInputs', () => {
  it('registers EXPO_PUBLIC_* as bundle task inputs idempotently', () => {
    const once = applyBundleEnvInputs(APP_GRADLE);
    expect(applyBundleEnvInputs(once)).toBe(once);
    expect(once).toContain("k.startsWith('EXPO_PUBLIC_')");
  });
});

describe('withAndroidRepositoryHardening — autolinking exclusions', () => {
  const { applyAutolinkingExclude, findImports } = require('../withAndroidRepositoryHardening');
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const SETTINGS = "plugins {}\nexpoAutolinking.useExpoModules()\nrootProject.name = 'eChargeX'\n";

  it('excludes JitPack-only modules before useExpoModules(), idempotently', () => {
    const once = applyAutolinkingExclude(SETTINGS, ['expo-blur']);
    expect(once).toMatch(/expoAutolinking\.exclude = \['expo-blur'\].*\nexpoAutolinking\.useExpoModules\(\)/);
    expect(applyAutolinkingExclude(once, ['expo-blur'])).toBe(once);
    expect(applyAutolinkingExclude(once, [])).toBe(SETTINGS);
  });

  it('detects app code importing an excluded module', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecx-src-'));
    const src = path.join(dir, 'src');
    fs.mkdirSync(path.join(src, 'components'), { recursive: true });
    fs.writeFileSync(path.join(src, 'components', 'Glass.tsx'), "import { BlurView } from 'expo-blur';\n");
    fs.writeFileSync(path.join(src, 'ok.ts'), "import { Image } from 'expo-image';\n// expo-blur in a comment\n");
    try {
      expect(findImports(src, ['expo-blur'])).toEqual([path.join('src', 'components', 'Glass.tsx')]);
      expect(findImports(src, [])).toEqual([]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
