import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath, URL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import configure from './app.config';
const mobileRoot = fileURLToPath(new URL('.', import.meta.url));
test('HouseGains build identity is isolated from the source product', () => {
  const config = configure({ config: { name: 'HouseGains', slug: 'housegains' } } as never);
  assert.equal(config.slug, 'housegains');
  assert.equal(config.scheme, 'housegains');
  assert.ok(config.ios?.bundleIdentifier?.startsWith('com.housegains.app'));
  assert.ok(config.android?.package?.startsWith('com.housegains.app'));
});

test('both variants share Firebase and keep separate native app IDs', () => {
  const previous = process.env.APP_VARIANT;
  const previousEmulators = process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS;
  try {
    delete process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS;
    process.env.APP_VARIANT = 'dev';
    const dev = configure({ config: {} } as never);
    assert.equal(dev.ios?.supportsTablet, false);
    assert.equal(dev.ios?.appStoreUrl, undefined);
    assert.equal(dev.extra?.firebaseProject, 'housegains');
    assert.equal(dev.ios?.bundleIdentifier, 'com.housegains.app.dev');
    assert.equal(dev.android?.package, 'com.housegains.app.dev');
    assert.equal(
      dev.ios?.googleServicesFile,
      './ios/HouseGains/Firebase/GoogleService-Info.dev.plist',
    );
    assert.equal(dev.android?.googleServicesFile, './android/app/src/dev/google-services.json');
    process.env.APP_VARIANT = 'prod';
    const prod = configure({ config: {} } as never);
    assert.equal(prod.ios?.supportsTablet, false);
    assert.equal(prod.ios?.appStoreUrl, 'https://apps.apple.com/app/id6835092605');
    assert.equal(prod.extra?.firebaseProject, 'housegains');
    assert.equal(prod.ios?.bundleIdentifier, 'com.housegains.app');
    assert.equal(prod.android?.package, 'com.housegains.app');
    assert.equal(
      prod.ios?.googleServicesFile,
      './ios/HouseGains/Firebase/GoogleService-Info.prod.plist',
    );
    assert.equal(
      prod.android?.googleServicesFile,
      './android/app/src/production/google-services.json',
    );
  } finally {
    if (previous === undefined) delete process.env.APP_VARIANT;
    else process.env.APP_VARIANT = previous;
    if (previousEmulators === undefined) delete process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS;
    else process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS = previousEmulators;
  }
});

for (const [variant, flavor, androidPackage] of [
  ['dev', 'dev', 'com.housegains.app.dev'],
  ['prod', 'production', 'com.housegains.app'],
]) {
  test(`${variant} resolves its Google web client and preserves an explicit override`, async () => {
    const googleServices = JSON.parse(
      await readFile(`${mobileRoot}/android/app/src/${flavor}/google-services.json`, 'utf8'),
    );
    const expected = googleServices.client
      .find(
        (client: { client_info: { android_client_info: { package_name: string } } }) =>
          client.client_info.android_client_info.package_name === androidPackage,
      )
      ?.oauth_client.find((client: { client_type: number }) => client.client_type === 3)?.client_id;
    assert.ok(typeof expected === 'string' && expected.trim(), 'Missing variant web OAuth client');

    const previousEnv = { ...process.env };
    const webClientKey = 'EXPO_PUBLIC_GOOGLE_OAUTH_WEB_CLIENT_ID';
    try {
      process.env.APP_VARIANT = variant;
      delete process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS;
      delete process.env[webClientKey];
      const resolveWebClient = () =>
        configure({
          projectRoot: mobileRoot,
          staticConfigPath: null,
          packageJsonPath: null,
          config: {},
        }).extra?.googleAuth?.webClientId;
      assert.ok(resolveWebClient() === expected, 'Expected the variant web OAuth client');
      process.env[webClientKey] = '  ';
      assert.ok(
        resolveWebClient() === expected,
        'Expected fallback for a whitespace-only override',
      );
      process.env[webClientKey] = '  test-web-client  ';
      assert.ok(resolveWebClient() === 'test-web-client', 'Expected the trimmed override');
    } finally {
      for (const key of ['APP_VARIANT', 'EXPO_PUBLIC_USE_FIREBASE_EMULATORS', webClientKey]) {
        if (previousEnv[key] === undefined) delete process.env[key];
        else process.env[key] = previousEnv[key];
      }
    }
  });
}

test('emulator config selects synthetic native SDK files only for dev', async () => {
  const previousEnv = { ...process.env };
  try {
    process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS = '1';
    process.env.EXPO_PUBLIC_GOOGLE_OAUTH_WEB_CLIENT_ID = 'test-web-client';
    process.env.APP_VARIANT = 'dev';
    const dev = configure({ config: {} } as never);
    assert.equal(dev.extra?.firebaseProject, 'demo-housegains');
    assert.ok(
      dev.extra?.googleAuth?.webClientId === '',
      'Expected Google Sign-In disabled in demo',
    );
    const androidPath = './android/app/src/demo-housegains/google-services.json';
    const iosPath = './ios/HouseGains/Firebase/GoogleService-Info.demo-housegains.plist';
    assert.equal(dev.android?.googleServicesFile, androidPath);
    assert.equal(dev.ios?.googleServicesFile, iosPath);
    const android = JSON.parse(await readFile(`${mobileRoot}/${androidPath}`, 'utf8'));
    assert.deepEqual(android.project_info, {
      project_number: '000000000000',
      project_id: 'demo-housegains',
    });
    const androidKey = android.client?.[0]?.api_key?.[0]?.current_key;
    assert.ok(
      typeof androidKey === 'string' &&
        /^A[A-Za-z0-9_-]{38}$/.test(androidKey) &&
        androidKey.includes('demo-housegains-placeholder') &&
        !androidKey.startsWith('AIza'),
      'Expected an SDK-valid Android demo placeholder',
    );
    const demoClient = [
      {
        client_info: {
          mobilesdk_app_id: '1:000000000000:android:0000000000000000000000',
          android_client_info: { package_name: dev.android?.package },
        },
        api_key: [{ current_key: androidKey }],
      },
    ];
    assert.ok(
      isDeepStrictEqual(android.client, demoClient),
      'Expected only the Android demo client and placeholder key',
    );
    const ios = await readFile(`${mobileRoot}/${iosPath}`, 'utf8');
    assert.ok(
      /<key>PROJECT_ID<\/key>\s*<string>demo-housegains<\/string>/.test(ios),
      'Expected the iOS demo project',
    );
    const iosKey = ios.match(/<key>API_KEY<\/key>\s*<string>([^<]+)<\/string>/)?.[1];
    assert.ok(iosKey === androidKey, 'Expected the same demo placeholder on iOS and Android');
    assert.ok(
      /<key>BUNDLE_ID<\/key>\s*<string>com\.housegains\.app\.dev<\/string>/.test(ios),
      'Expected the iOS development bundle ID',
    );

    process.env.APP_VARIANT = 'prod';
    const prod = configure({ config: {} } as never);
    assert.equal(prod.extra?.firebaseProject, 'housegains');
    assert.equal(
      prod.ios?.googleServicesFile,
      './ios/HouseGains/Firebase/GoogleService-Info.prod.plist',
    );
    assert.equal(
      prod.android?.googleServicesFile,
      './android/app/src/production/google-services.json',
    );
  } finally {
    for (const key of [
      'APP_VARIANT',
      'EXPO_PUBLIC_USE_FIREBASE_EMULATORS',
      'EXPO_PUBLIC_GOOGLE_OAUTH_WEB_CLIENT_ID',
    ]) {
      if (previousEnv[key] === undefined) delete process.env[key];
      else process.env[key] = previousEnv[key];
    }
  }
});

test('no expo-updates native leftovers remain', async () => {
  for (const file of ['Expo.plist', 'Expo.dev.plist']) {
    await assert.rejects(readFile(`${mobileRoot}/ios/HouseGains/Supporting/${file}`, 'utf8'));
  }
  const manifest = await readFile(`${mobileRoot}/android/app/src/main/AndroidManifest.xml`, 'utf8');
  assert.ok(!manifest.includes('expo.modules.updates'));
});

test('the iOS app build number follows the Xcode build setting used by release CI', async () => {
  const info = await readFile(`${mobileRoot}/ios/HouseGains/Info.plist`, 'utf8');
  const version = info.match(/<key>CFBundleVersion<\/key>\s*<string>([^<]+)<\/string>/)?.[1];
  assert.equal(version, '$(CURRENT_PROJECT_VERSION)');
});

test('invite link routing matches the checked-in native configuration', async () => {
  const config = configure({
    projectRoot: mobileRoot,
    staticConfigPath: null,
    packageJsonPath: null,
    config: {},
  });
  const host = 'housegains.web.app';
  assert.deepEqual(config.ios?.associatedDomains, [`applinks:${host}`]);
  const entitlements = await readFile(
    `${mobileRoot}/ios/HouseGains/HouseGains.entitlements`,
    'utf8',
  );
  assert.ok(entitlements.includes(`<string>applinks:${host}</string>`));

  const filter = config.android?.intentFilters?.find(({ autoVerify }) => autoVerify);
  assert.deepEqual(filter?.data, [
    { scheme: 'https', host, pathPrefix: '/j/' },
    { scheme: 'https', host, pathPrefix: '/join/' },
  ]);
  const manifest = await readFile(`${mobileRoot}/android/app/src/main/AndroidManifest.xml`, 'utf8');
  for (const route of ['/j/', '/join/']) {
    assert.ok(
      manifest.includes(
        `android:scheme="https" android:host="${host}" android:pathPrefix="${route}"`,
      ),
    );
  }
});
