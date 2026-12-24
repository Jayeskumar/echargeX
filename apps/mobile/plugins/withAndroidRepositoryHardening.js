// @ts-check
/**
 * eChargeX config plugin — Maven repository hardening for android/build.gradle.
 *
 * The Expo template adds `maven { url 'https://www.jitpack.io' }` to every project. JitPack builds
 * artifacts on demand from arbitrary GitHub sources, which is a supply-chain risk for an
 * enterprise build and is blocked on many corporate networks/CI egress policies. None of
 * eChargeX's native dependencies need it (everything resolves from google() + mavenCentral()),
 * so we remove it. Set ECX_ANDROID_ALLOW_JITPACK=1 at prebuild time to keep it if a future
 * dependency genuinely requires it.
 */
const { withProjectBuildGradle, createRunOncePlugin } = require('expo/config-plugins');

const JITPACK_LINE = /^[ \t]*maven\s*\{\s*url\s*\(?\s*['"]https:\/\/(?:www\.)?jitpack\.io\/?['"]\s*\)?\s*\}[ \t]*\r?\n/gm;

/**
 * @param {string} contents
 * @returns {string}
 */
function removeJitpack(contents) {
  return contents.replace(JITPACK_LINE, '');
}

/** @type {import('expo/config-plugins').ConfigPlugin<void>} */
const withAndroidRepositoryHardening = (config) =>
  withProjectBuildGradle(config, (cfg) => {
    const allow = /^(1|true|yes)$/i.test(process.env.ECX_ANDROID_ALLOW_JITPACK ?? '');
    if (!allow && cfg.modResults.language === 'groovy') {
      cfg.modResults.contents = removeJitpack(cfg.modResults.contents);
    }
    return cfg;
  });

module.exports = createRunOncePlugin(withAndroidRepositoryHardening, 'echargex-android-repository-hardening', '1.0.0');
module.exports.removeJitpack = removeJitpack;
