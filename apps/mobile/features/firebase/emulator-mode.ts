import { getApp } from '@react-native-firebase/app';

export const firebaseEmulatorsEnabled = getApp().options.projectId === 'demo-housegains';

if (
  __DEV__ &&
  process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS === '1' &&
  !firebaseEmulatorsEnabled
) {
  throw new Error(
    'Firebase emulators require a native demo-housegains app. ' +
      'Export EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1 and rebuild from apps/mobile ' +
      'with bun run android:dev or bun run ios:dev.',
  );
}
