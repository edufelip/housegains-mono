import { getApp } from '@react-native-firebase/app';
import { Platform, Pressable } from 'react-native';
import { firebaseEmulatorsEnabled } from '@/features/firebase/emulator-mode';
import type { PropsWithChildren } from 'react';

// Public Firebase app IDs for the com.housegains.app.dev native registrations.
export const devFirebaseAppIds = {
  android: '1:1096770967095:android:f429ec5e7ba25ce207d1b2',
  ios: '1:1096770967095:ios:cdfc6b6f7cf10b1907d1b2',
};

function crashForCrashlyticsTest() {
  const { default: crashlytics } =
    require('@react-native-firebase/crashlytics') as typeof import('@react-native-firebase/crashlytics');
  crashlytics().crash();
}

export function SettingsCrashTrigger({ children }: PropsWithChildren) {
  if (firebaseEmulatorsEnabled || (Platform.OS !== 'android' && Platform.OS !== 'ios')) {
    return children;
  }
  if (getApp().options.appId !== devFirebaseAppIds[Platform.OS]) return children;

  return (
    <Pressable accessible={false} delayLongPress={5000} onLongPress={crashForCrashlyticsTest}>
      {children}
    </Pressable>
  );
}
