import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';

const DEFAULT_TERMS_URL = 'https://housegains.web.app/terms/';
const DEFAULT_PRIVACY_POLICY_URL = 'https://housegains.web.app/privacy/';
const SUPPORT_URL = 'https://housegains.web.app/support/';
const DELETE_ACCOUNT_URL = 'https://housegains.web.app/delete-account/';

type AppVariant = 'dev' | 'prod';

type VariantConfig = {
  name: string;
  iosBundleId: string;
  androidPackage: string;
};

type TermsConfig = {
  requiredVersion: string;
  url: string;
  privacyPolicyUrl: string;
};

type GoogleAuthConfig = {
  androidClientId: string;
  iosClientId: string;
  webClientId: string;
};

type AppleWebAuthConfig = {
  clientId: string;
  redirectUri: string;
};

function resolveTermsConfig(): TermsConfig {
  const requiredVersion = process.env.EXPO_PUBLIC_TERMS_REQUIRED_VERSION?.trim() || 'v1';
  const url = process.env.EXPO_PUBLIC_TERMS_URL?.trim() || DEFAULT_TERMS_URL;
  const privacyPolicyUrl =
    process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL?.trim() || DEFAULT_PRIVACY_POLICY_URL;

  return {
    requiredVersion,
    url,
    privacyPolicyUrl,
  };
}

type GoogleServices = {
  project_info?: { project_id?: string };
  client?: {
    client_info?: { android_client_info?: { package_name?: string } };
    oauth_client?: { client_type?: number; client_id?: string }[];
  }[];
};

function readGoogleWebClientId(googleServicesFile: string, androidPackage: string): string {
  try {
    const services: GoogleServices = JSON.parse(
      readFileSync(resolve(__dirname, googleServicesFile), 'utf8'),
    );
    if (services.project_info?.project_id === 'housegains') {
      const client = services.client?.find(
        (entry) => entry.client_info?.android_client_info?.package_name === androidPackage,
      );
      const webClient = client?.oauth_client?.find(
        (entry) => entry.client_type === 3 && entry.client_id?.trim(),
      );
      if (webClient?.client_id) return webClient.client_id.trim();
    }
  } catch {
    // Use the same value-free diagnostic for missing and malformed config.
  }
  throw new Error(
    `Missing Google OAuth web client for ${androidPackage} in ${googleServicesFile}.`,
  );
}

function resolveGoogleAuthConfig(
  googleServicesFile: string,
  androidPackage: string,
  useFirebaseEmulators: boolean,
): GoogleAuthConfig {
  return {
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_OAUTH_IOS_CLIENT_ID?.trim() ?? '',
    androidClientId: process.env.EXPO_PUBLIC_GOOGLE_OAUTH_ANDROID_CLIENT_ID?.trim() ?? '',
    webClientId: useFirebaseEmulators
      ? ''
      : process.env.EXPO_PUBLIC_GOOGLE_OAUTH_WEB_CLIENT_ID?.trim() ||
        readGoogleWebClientId(googleServicesFile, androidPackage),
  };
}

function resolveAppleWebAuthConfig(): AppleWebAuthConfig {
  return {
    clientId: process.env.EXPO_PUBLIC_APPLE_WEB_CLIENT_ID?.trim() ?? '',
    redirectUri: process.env.EXPO_PUBLIC_APPLE_WEB_REDIRECT_URI?.trim() ?? '',
  };
}

const VARIANT_IDENTIFIERS: Record<AppVariant, VariantConfig> = {
  dev: {
    name: 'HouseGains Dev',
    iosBundleId: 'com.housegains.app.dev',
    androidPackage: 'com.housegains.app.dev',
  },
  prod: {
    name: 'HouseGains',
    iosBundleId: 'com.housegains.app',
    androidPackage: 'com.housegains.app',
  },
};

export default ({ config }: ConfigContext): ExpoConfig => {
  const variant = process.env.APP_VARIANT === 'prod' ? 'prod' : 'dev';
  const { name, iosBundleId, androidPackage } = VARIANT_IDENTIFIERS[variant];
  const useFirebaseEmulators =
    variant === 'dev' && process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS === '1';
  const terms = resolveTermsConfig();
  const googleServicesFile = useFirebaseEmulators
    ? './android/app/src/demo-housegains/google-services.json'
    : `./android/app/src/${variant === 'prod' ? 'production' : 'dev'}/google-services.json`;
  const googleAuth = resolveGoogleAuthConfig(
    googleServicesFile,
    androidPackage,
    useFirebaseEmulators,
  );
  const appleWebAuth = resolveAppleWebAuthConfig();

  return {
    ...config,
    name,
    slug: 'housegains',
    version: '1.0.0',
    orientation: 'portrait',
    icon: './assets/images/icon.png',
    scheme: 'housegains',
    userInterfaceStyle: 'automatic',
    newArchEnabled: true,
    ios: {
      appStoreUrl: variant === 'prod' ? 'https://apps.apple.com/app/id6835092605' : undefined,
      scheme:
        variant === 'prod'
          ? 'com.googleusercontent.apps.1096770967095-3t1p5h5q7q3vc4r052piuj70t36eo161'
          : 'com.googleusercontent.apps.1096770967095-0ubdh84a5vgi87b35ol7l5hphj69fuaa',
      googleServicesFile: useFirebaseEmulators
        ? './ios/HouseGains/Firebase/GoogleService-Info.demo-housegains.plist'
        : `./ios/HouseGains/Firebase/GoogleService-Info.${variant}.plist`,
      supportsTablet: false,
      bundleIdentifier: iosBundleId,
      associatedDomains: ['applinks:housegains.web.app'],
      infoPlist: {
        CFBundleLocalizations: ['en', 'pt-BR', 'es', 'fr', 'de', 'it'],
        UIApplicationSceneManifest: {
          UIApplicationSupportsMultipleScenes: false,
          UISceneConfigurations: {
            UIWindowSceneSessionRoleApplication: [
              {
                UISceneClassName: 'UIWindowScene',
                UISceneConfigurationName: 'Default Configuration',
                UISceneDelegateClassName: 'HouseGainsSceneDelegate',
              },
            ],
          },
        },
        NSCameraUsageDescription:
          'HouseGains uses the camera to scan household invitation QR codes.',
        // Native permission strings live in ios/HouseGains/Info.plist (native folders are maintained by hand).
      },
    },
    android: {
      adaptiveIcon: {
        backgroundColor: '#2563EB',
        foregroundImage: './assets/images/android-icon-foreground.png',
        backgroundImage: './assets/images/android-icon-background.png',
        monochromeImage: './assets/images/android-icon-monochrome.png',
      },
      edgeToEdgeEnabled: true,
      predictiveBackGestureEnabled: false,
      package: androidPackage,
      googleServicesFile,
      blockedPermissions: [
        'android.permission.RECORD_AUDIO',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.ACCESS_WIFI_STATE',
      ],
      // Fallback target of the "rate the app" banner when the native review dialog is unavailable.
      playStoreUrl: `https://play.google.com/store/apps/details?id=${androidPackage}`,
      intentFilters: [
        {
          action: 'VIEW',
          autoVerify: true,
          category: ['BROWSABLE', 'DEFAULT'],
          data: [
            { scheme: 'https', host: 'housegains.web.app', pathPrefix: '/j/' },
            { scheme: 'https', host: 'housegains.web.app', pathPrefix: '/join/' },
          ],
        },
      ],
    },
    web: {
      output: 'single',
      favicon: './assets/images/favicon.png',
    },
    plugins: [
      'expo-apple-authentication',
      ['expo-router', { root: './housegains-app' }],
      'expo-localization',
      // expo-camera native permissions are applied directly to ios/HouseGains/Info.plist and
      // android/app/src/main/AndroidManifest.xml (no expo prebuild policy).
      [
        'expo-splash-screen',
        {
          image: './assets/images/splash-icon.png',
          imageWidth: 200,
          resizeMode: 'contain',
          backgroundColor: '#2563EB',
          dark: {
            backgroundColor: '#2563EB',
          },
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
    },
    extra: {
      appVariant: variant,
      firebaseProject: useFirebaseEmulators ? 'demo-housegains' : 'housegains',
      terms,
      supportUrl: SUPPORT_URL,
      deleteAccountUrl: DELETE_ACCOUNT_URL,
      googleAuth,
      appleWebAuth,
    },
  };
};
