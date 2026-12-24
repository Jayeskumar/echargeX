import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * eChargeX app configuration.
 * Build-time switches (set in the shell / EAS profile):
 *   APP_VARIANT            development | preview | production   (default: preview)
 *   EXPO_PUBLIC_API_MODE   mock | http                          (default: mock)
 *   EXPO_PUBLIC_API_BASE_URL, EXPO_PUBLIC_MAP_STYLE_URL         (optional)
 */
const VARIANT = (process.env.APP_VARIANT ?? 'preview') as 'development' | 'preview' | 'production';
const VERSION = '1.0.0';
const BUILD_NUMBER = Number(process.env.APP_BUILD_NUMBER ?? 1);
/**
 * Native build switches (read at `expo prebuild` time; see docs/operations/android-build.md):
 *   ECX_ANDROID_MINIFY=1     enable R8 code + resource shrinking for release builds (default off)
 *   ECX_ANDROID_ABIS         comma-separated ABIs (default arm64-v8a,armeabi-v7a) — plugins/withAndroidGradleProperties
 *   ECX_UPLOAD_*             release keystore, read by Gradle at build time — plugins/withAndroidReleaseSigning
 *   ECX_ANDROID_ALLOW_CLEARTEXT=1  allow http:// in release builds (QA against a LAN API only; default off)
 */
const isTruthy = (v: string | undefined): boolean => /^(1|true|yes)$/i.test(v ?? '');
const ANDROID_MINIFY = isTruthy(process.env.ECX_ANDROID_MINIFY);
const ANDROID_ALLOW_CLEARTEXT = isTruthy(process.env.ECX_ANDROID_ALLOW_CLEARTEXT);

const appName = VARIANT === 'production' ? 'eChargeX' : VARIANT === 'preview' ? 'eChargeX' : 'eChargeX (Dev)';
const bundleId = VARIANT === 'development' ? 'com.echargex.app.dev' : 'com.echargex.app';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: appName,
  slug: 'echargex',
  scheme: 'echargex',
  version: VERSION,
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#0A1628',
  ios: {
    bundleIdentifier: bundleId,
    buildNumber: String(BUILD_NUMBER),
    supportsTablet: true,
    infoPlist: {
      NSLocationWhenInUseUsageDescription:
        'eChargeX uses your location to show charging stations near you and distances to them.',
      NSPhotoLibraryUsageDescription: 'Charging station operators can attach photos of their stations.',
      NSCameraUsageDescription: 'Charging station operators can take photos of their stations.',
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: bundleId,
    versionCode: BUILD_NUMBER,
    adaptiveIcon: {
      backgroundColor: '#0A1628',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'],
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      // Template default; only needed by the RN dev menu, which the debug manifest still declares.
      'android.permission.SYSTEM_ALERT_WINDOW',
    ],
    predictiveBackGestureEnabled: false,
  },
  web: {
    favicon: './assets/favicon.png',
    bundler: 'metro',
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 180,
        resizeMode: 'contain',
        backgroundColor: '#0A1628',
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'eChargeX uses your location to show charging stations near you and distances to them.',
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission: 'Charging station operators can attach photos of their stations.',
        cameraPermission: 'Charging station operators can take photos of their stations.',
      },
    ],
    '@maplibre/maplibre-react-native',
    'expo-secure-store',
    'expo-localization',
    'expo-font',
    'expo-web-browser',
    'expo-image',
    [
      'expo-build-properties',
      {
        android: {
          enableMinifyInReleaseBuilds: ANDROID_MINIFY,
          enableShrinkResourcesInReleaseBuilds: ANDROID_MINIFY,
          enablePngCrunchInReleaseBuilds: true,
          // Map tiles + API are HTTPS-only; cleartext stays allowed in debug builds (Metro) via the debug manifest.
          usesCleartextTraffic: ANDROID_ALLOW_CLEARTEXT,
        },
      },
    ],
    // ── Native build configuration (local config plugins, see ./plugins) ──
    './plugins/withAndroidGradleProperties',
    './plugins/withAndroidReleaseSigning',
    './plugins/withAndroidRepositoryHardening',
    './plugins/withAndroidBundleEnvInputs',
  ],
  experiments: {
    typedRoutes: true,
  },
  // EAS: set EAS_PROJECT_ID (from `eas init`) to link cloud builds; see docs/operations/ios-build.md.
  ...(process.env.EXPO_OWNER ? { owner: process.env.EXPO_OWNER } : {}),
  extra: {
    variant: VARIANT,
    ...(process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : {}),
  },
});
