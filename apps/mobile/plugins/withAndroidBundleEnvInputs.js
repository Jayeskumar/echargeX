// @ts-check
/**
 * eChargeX config plugin — make build-time environment variables real Gradle task inputs.
 *
 * The JS bundle (`createBundle<Variant>JsAndAssets`) inlines EXPO_PUBLIC_* variables and the
 * embedded Expo config depends on APP_VARIANT / APP_BUILD_NUMBER, but Gradle doesn't know that:
 * re-running `./gradlew assembleRelease` with a different EXPO_PUBLIC_API_MODE in an existing
 * android/ folder would consider those tasks UP-TO-DATE and ship a stale bundle. Registering the
 * values as task inputs makes Gradle re-run the tasks whenever they change.
 */
const { withAppBuildGradle, createRunOncePlugin } = require('expo/config-plugins');

const TAG_BEGIN = '// @generated begin echargex-bundle-env-inputs — managed by plugins/withAndroidBundleEnvInputs.js';
const TAG_END = '// @generated end echargex-bundle-env-inputs';

const SNIPPET = `
${TAG_BEGIN}
def ecxBundleEnv = System.getenv().findAll { k, v ->
    k.startsWith('EXPO_PUBLIC_') || k in ['APP_VARIANT', 'APP_BUILD_NUMBER', 'NODE_ENV']
}.sort()
tasks.configureEach { t ->
    if ((t.name.startsWith('createBundle') && t.name.endsWith('JsAndAssets')) || t.name.toLowerCase().contains('expoconfig')) {
        ecxBundleEnv.each { k, v -> t.inputs.property("ecxEnv.$k", v) }
    }
}
${TAG_END}
`;

/**
 * @param {string} contents
 * @returns {string}
 */
function applyBundleEnvInputs(contents) {
  const start = contents.indexOf(TAG_BEGIN);
  if (start !== -1) {
    const end = contents.indexOf(TAG_END, start);
    if (end === -1) throw new Error('[withAndroidBundleEnvInputs] begin tag without end tag in app/build.gradle');
    contents = contents.slice(0, start).trimEnd() + '\n' + contents.slice(end + TAG_END.length).trimStart();
  }
  return contents.trimEnd() + '\n' + SNIPPET;
}

/** @type {import('expo/config-plugins').ConfigPlugin<void>} */
const withAndroidBundleEnvInputs = (config) =>
  withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language === 'groovy') {
      cfg.modResults.contents = applyBundleEnvInputs(cfg.modResults.contents);
    }
    return cfg;
  });

module.exports = createRunOncePlugin(withAndroidBundleEnvInputs, 'echargex-android-bundle-env-inputs', '1.0.0');
module.exports.applyBundleEnvInputs = applyBundleEnvInputs;
