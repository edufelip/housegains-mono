const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const resolveRequest = config.resolver.resolveRequest;
const iosBundleId = process.env.PRODUCT_BUNDLE_IDENTIFIER;
const enableSettingsCrashTrigger =
  process.env.APP_VARIANT === 'dev' &&
  process.env.EXPO_PUBLIC_ENV !== 'prod' &&
  process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS !== '1';

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    enableSettingsCrashTrigger &&
    (platform === 'ios' || platform === 'android') &&
    (platform !== 'ios' || iosBundleId === undefined || iosBundleId === 'com.housegains.app.dev') &&
    moduleName === '../observability/settings-crash-trigger'
  ) {
    return {
      type: 'sourceFile',
      filePath: path.join(__dirname, 'features/observability/settings-crash-trigger.dev.tsx'),
    };
  }
  return (resolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
