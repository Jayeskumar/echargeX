// @ts-check
/**
 * eChargeX config plugin — Android release signing.
 *
 * Adds a `release` signingConfig to android/app/build.gradle whose credentials are read AT GRADLE
 * EXECUTION TIME (never baked into generated files) from, in order of precedence:
 *   1. environment variables   ECX_UPLOAD_STORE_FILE, ECX_UPLOAD_STORE_PASSWORD,
 *                              ECX_UPLOAD_KEY_ALIAS,  ECX_UPLOAD_KEY_PASSWORD
 *   2. Gradle properties       same names, e.g. in ~/.gradle/gradle.properties or -PECX_UPLOAD_...
 *
 * Relative ECX_UPLOAD_STORE_FILE paths are resolved against apps/mobile (the Expo project root).
 *
 * Behaviour:
 *   - all four values present        → release builds are signed with the upload key.
 *   - none present                   → release builds fall back to the debug keystore and Gradle
 *                                       prints a loud "PREVIEW SIGNING" banner. Fine for internal
 *                                       preview APKs, NOT acceptable for the Play Store.
 *   - some but not all present       → build fails (misconfiguration must never silently degrade).
 *   - ECX_REQUIRE_RELEASE_SIGNING=true and no keystore → build fails (used for store bundles).
 *
 * Keystores must never be committed (*.jks / *.keystore are git-ignored). See
 * docs/operations/android-build.md for generating an upload key and enrolling in Play App Signing.
 */
const { withAppBuildGradle, createRunOncePlugin } = require('expo/config-plugins');

const TAG_BEGIN = '// @generated begin echargex-release-signing — managed by plugins/withAndroidReleaseSigning.js';
const TAG_END = '// @generated end echargex-release-signing';

const GRADLE_SNIPPET = `
${TAG_BEGIN}
def ecxSigningValue = { String key ->
    def value = System.getenv(key) ?: (project.hasProperty(key) ? project.property(key) : null)
    return value != null && value.toString().trim() ? value.toString().trim() : null
}
def ecxSigningKeys = ['ECX_UPLOAD_STORE_FILE', 'ECX_UPLOAD_STORE_PASSWORD', 'ECX_UPLOAD_KEY_ALIAS', 'ECX_UPLOAD_KEY_PASSWORD']
def ecxProvidedKeys = ecxSigningKeys.findAll { ecxSigningValue(it) != null }
def ecxRequireSigning = (ecxSigningValue('ECX_REQUIRE_RELEASE_SIGNING') ?: 'false').toBoolean()
def ecxReleaseRequested = gradle.startParameter.taskNames.any { it.toLowerCase().contains('release') }

if (!ecxProvidedKeys.isEmpty() && ecxProvidedKeys.size() != ecxSigningKeys.size()) {
    throw new GradleException("[eChargeX] Incomplete release signing configuration. Missing: " +
        (ecxSigningKeys - ecxProvidedKeys).join(', ') + ". Provide all of " + ecxSigningKeys.join(', ') +
        " or none of them (preview signing).")
}

def ecxHasUploadKey = ecxProvidedKeys.size() == ecxSigningKeys.size()
if (ecxHasUploadKey) {
    def ecxStoreFile = new File(ecxSigningValue('ECX_UPLOAD_STORE_FILE'))
    if (!ecxStoreFile.isAbsolute()) {
        ecxStoreFile = new File(projectRoot, ecxStoreFile.path)
    }
    if (!ecxStoreFile.isFile()) {
        throw new GradleException("[eChargeX] ECX_UPLOAD_STORE_FILE does not exist: " + ecxStoreFile.absolutePath)
    }
    android.signingConfigs.create('release') {
        storeFile ecxStoreFile
        storePassword ecxSigningValue('ECX_UPLOAD_STORE_PASSWORD')
        keyAlias ecxSigningValue('ECX_UPLOAD_KEY_ALIAS')
        keyPassword ecxSigningValue('ECX_UPLOAD_KEY_PASSWORD')
        enableV1Signing true
        enableV2Signing true
        enableV3Signing true
    }
    android.buildTypes.release.signingConfig = android.signingConfigs.release
    if (ecxReleaseRequested) {
        logger.lifecycle("[eChargeX] Release signing: upload key '" + ecxSigningValue('ECX_UPLOAD_KEY_ALIAS') + "' from " + ecxStoreFile.absolutePath)
    }
} else {
    if (ecxRequireSigning && ecxReleaseRequested) {
        throw new GradleException("[eChargeX] ECX_REQUIRE_RELEASE_SIGNING=true but no upload keystore was provided. " +
            "Set " + ecxSigningKeys.join(', ') + " (see docs/operations/android-build.md).")
    }
    android.buildTypes.release.signingConfig = android.signingConfigs.debug
    if (ecxReleaseRequested) {
        logger.warn("""
==========================================================================================
[eChargeX] PREVIEW SIGNING: no upload keystore configured (ECX_UPLOAD_* not set).
           The release build is signed with the DEBUG keystore. This is fine for internal
           preview/QA APKs but MUST NOT be uploaded to Google Play.
==========================================================================================""")
    }
}
${TAG_END}
`;

/**
 * Idempotently append (or replace) the managed signing block (exported for unit tests).
 * @param {string} contents
 * @returns {string}
 */
function applyReleaseSigning(contents) {
  const start = contents.indexOf(TAG_BEGIN);
  if (start !== -1) {
    const end = contents.indexOf(TAG_END, start);
    if (end === -1) throw new Error('[withAndroidReleaseSigning] found begin tag without end tag in app/build.gradle');
    contents = contents.slice(0, start).trimEnd() + '\n' + contents.slice(end + TAG_END.length).trimStart();
  }
  if (!/def\s+projectRoot\s*=/.test(contents)) {
    throw new Error('[withAndroidReleaseSigning] expected `def projectRoot = ...` in app/build.gradle (Expo template changed?)');
  }
  if (!/signingConfigs\s*\{[\s\S]*?debug\s*\{/.test(contents)) {
    throw new Error('[withAndroidReleaseSigning] expected a debug signingConfig in app/build.gradle (Expo template changed?)');
  }
  return contents.trimEnd() + '\n' + GRADLE_SNIPPET;
}

/** @type {import('expo/config-plugins').ConfigPlugin<void>} */
const withAndroidReleaseSigning = (config) =>
  withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('[withAndroidReleaseSigning] only Groovy app/build.gradle is supported');
    }
    cfg.modResults.contents = applyReleaseSigning(cfg.modResults.contents);
    return cfg;
  });

module.exports = createRunOncePlugin(withAndroidReleaseSigning, 'echargex-android-release-signing', '1.0.0');
module.exports.applyReleaseSigning = applyReleaseSigning;
module.exports.TAG_BEGIN = TAG_BEGIN;
module.exports.TAG_END = TAG_END;
