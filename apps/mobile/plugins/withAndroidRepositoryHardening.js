// @ts-check
/**
 * eChargeX config plugin — Maven repository hardening (no JitPack by default).
 *
 * JitPack builds artifacts on demand from arbitrary GitHub sources: a supply-chain risk for an
 * enterprise build, and blocked on many corporate / CI egress policies. JitPack is added twice:
 *   1. by the Expo template (`maven { url 'https://www.jitpack.io' }` in android/build.gradle), and
 *   2. by the React Native Gradle plugin (`includeJitpackRepository`, default true).
 * This plugin removes (1) and sets `includeJitpackRepository=false` for (2).
 *
 * The only native dependency of this app that lives exclusively on JitPack is expo-blur's
 * `com.github.Dimezis:BlurView` (expo-blur is installed but not used by app code). So, while JitPack
 * is disabled, the modules in JITPACK_ONLY_MODULES are excluded from Android autolinking
 * (`expoAutolinking.exclude` in settings.gradle). To protect against a silent runtime crash, prebuild
 * FAILS if app source imports one of those modules while it is excluded.
 *
 * Set ECX_ANDROID_ALLOW_JITPACK=1 at prebuild time to keep JitPack and all modules (e.g. once
 * expo-blur is actually used and jitpack.io is reachable / proxied by your repository manager).
 *
 * React Native 0.88 puts its CDN (repo.reactnative.dev) in front of Maven Central for the
 * com.facebook.react / com.facebook.hermes groups. NOTE: disabling it does NOT remove the need for
 * that host — Maven Central itself answers the react-android / hermes-android AARs with
 * `301 → https://repo.reactnative.dev/maven2/...`. So by default we keep React Native's behaviour and
 * leave the decision to build time (env RCT_REACT_NATIVE_MAVEN_MIRROR_ENABLED, which
 * scripts/lib/android-build-common.sh sets to false when ECX_MAVEN_CENTRAL_MIRROR routes Maven
 * Central through a repository manager that follows the redirect server-side).
 * ECX_ANDROID_RN_MAVEN_MIRROR=0|1 at prebuild time pins it as a Gradle property instead.
 */
const fs = require('fs');
const path = require('path');
const { withProjectBuildGradle, withSettingsGradle, withGradleProperties, createRunOncePlugin } = require('expo/config-plugins');

/** Native modules whose Android dependencies are published only on JitPack. */
const JITPACK_ONLY_MODULES = ['expo-blur'];

const JITPACK_LINE = /^[ \t]*maven\s*\{\s*url\s*\(?\s*['"]https:\/\/(?:www\.)?jitpack\.io\/?['"]\s*\)?\s*\}[ \t]*\r?\n/gm;
const EXCLUDE_TAG = '// @generated echargex-autolinking-exclude (plugins/withAndroidRepositoryHardening.js)';

const isTruthy = (/** @type {string | undefined} */ v) => /^(1|true|yes)$/i.test(v ?? '');

/**
 * @param {string} contents
 * @returns {string}
 */
function removeJitpack(contents) {
  return contents.replace(JITPACK_LINE, '');
}

/**
 * Insert `expoAutolinking.exclude = [...]` right before `expoAutolinking.useExpoModules()`.
 * @param {string} contents settings.gradle
 * @param {string[]} modules
 * @returns {string}
 */
function applyAutolinkingExclude(contents, modules) {
  const cleaned = contents.replace(new RegExp(`^.*${EXCLUDE_TAG.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}\\r?\\n`, 'm'), '');
  if (!modules.length) return cleaned;
  const anchor = /^([ \t]*)expoAutolinking\.useExpoModules\(\)/m;
  if (!anchor.test(cleaned)) {
    throw new Error('[withAndroidRepositoryHardening] `expoAutolinking.useExpoModules()` not found in settings.gradle');
  }
  const list = modules.map((m) => `'${m}'`).join(', ');
  return cleaned.replace(anchor, (line, indent) => `${indent}expoAutolinking.exclude = [${list}] ${EXCLUDE_TAG}\n${line}`);
}

/**
 * Return the source files (relative paths) that import any of `modules`.
 * @param {string} srcDir
 * @param {string[]} modules
 * @returns {string[]}
 */
function findImports(srcDir, modules) {
  if (!modules.length || !fs.existsSync(srcDir)) return [];
  const pattern = new RegExp(`(?:from\\s+|require\\(\\s*|import\\(\\s*|import\\s+)['"](?:${modules.join('|')})(?:/[^'"]*)?['"]`);
  /** @type {string[]} */
  const hits = [];
  /** @param {string} dir */
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(?:[cm]?[jt]sx?)$/.test(entry.name) && pattern.test(fs.readFileSync(full, 'utf8'))) {
        hits.push(path.relative(path.dirname(srcDir), full));
      }
    }
  };
  walk(srcDir);
  return hits;
}

/** @type {import('expo/config-plugins').ConfigPlugin<void>} */
const withAndroidRepositoryHardening = (config) => {
  const allowJitpack = isTruthy(process.env.ECX_ANDROID_ALLOW_JITPACK);
  const excluded = allowJitpack ? [] : JITPACK_ONLY_MODULES;

  config = withProjectBuildGradle(config, (cfg) => {
    if (!allowJitpack && cfg.modResults.language === 'groovy') {
      cfg.modResults.contents = removeJitpack(cfg.modResults.contents);
    }
    return cfg;
  });

  config = withGradleProperties(config, (cfg) => {
    /** @type {Record<string, string>} */
    const props = { includeJitpackRepository: String(allowJitpack) };
    const rnMirror = process.env.ECX_ANDROID_RN_MAVEN_MIRROR;
    if (rnMirror != null && rnMirror.trim() !== '') {
      props['react.internal.reactNativeMavenMirrorEnabled'] = String(isTruthy(rnMirror));
    }
    cfg.modResults = cfg.modResults.filter((i) => !(i.type === 'property' && i.key in props));
    for (const [key, value] of Object.entries(props)) cfg.modResults.push({ type: 'property', key, value });
    return cfg;
  });

  config = withSettingsGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') return cfg;
    const offenders = findImports(path.join(cfg.modRequest.projectRoot, 'src'), excluded);
    if (offenders.length) {
      throw new Error(
        `[withAndroidRepositoryHardening] ${offenders.join(', ')} import(s) ${excluded.join(', ')}, whose Android ` +
          'dependency is only published on JitPack, which is disabled. Either remove the import(s), or allow ' +
          'JitPack with ECX_ANDROID_ALLOW_JITPACK=1 (requires network access to jitpack.io or a proxy of it).',
      );
    }
    cfg.modResults.contents = applyAutolinkingExclude(cfg.modResults.contents, excluded);
    return cfg;
  });

  return config;
};

module.exports = createRunOncePlugin(withAndroidRepositoryHardening, 'echargex-android-repository-hardening', '1.1.0');
module.exports.removeJitpack = removeJitpack;
module.exports.applyAutolinkingExclude = applyAutolinkingExclude;
module.exports.findImports = findImports;
module.exports.JITPACK_ONLY_MODULES = JITPACK_ONLY_MODULES;
