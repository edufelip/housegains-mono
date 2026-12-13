// Chore reminder permission, device token storage and the reminder preference.
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';
import messaging from '@react-native-firebase/messaging';
import { useEffect, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { nextFcmTokens } from './reminder-rules';

async function requestPermission(): Promise<boolean> {
  // Android 13+ needs a runtime grant for notifications; earlier versions grant it at install.
  if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    if (result !== PermissionsAndroid.RESULTS.GRANTED) return false;
  }
  const status = await messaging().requestPermission();
  return (
    status === messaging.AuthorizationStatus.AUTHORIZED ||
    status === messaging.AuthorizationStatus.PROVISIONAL
  );
}

/** Prepare a device token update, dropping the oldest past the limit. */
function tokenUpdate(tokens: unknown, token: string) {
  const existing = Array.isArray(tokens)
    ? tokens.filter((value): value is string => typeof value === 'string')
    : [];
  return existing.length > 10 || (existing.length === 10 && !existing.includes(token))
    ? { fcmTokens: nextFcmTokens(existing, token) }
    : { fcmTokens: firestore.FieldValue.arrayUnion(token) };
}

function isReminderOn(data: Record<string, unknown> | undefined): boolean {
  const tokens = data?.fcmTokens;
  return data?.remindersEnabled === true && Array.isArray(tokens) && tokens.length > 0;
}

/** Asks for permission, then stores this device's token. Resolves false when permission is denied. */
export async function enableReminders(): Promise<boolean> {
  const uid = auth().currentUser?.uid;
  if (!uid) return false;
  if (!(await requestPermission())) return false;
  const token = await messaging().getToken();
  const ref = firestore().doc(`users/${uid}`);
  const snapshot = await ref.get();
  await ref.update({ ...tokenUpdate(snapshot.data()?.fcmTokens, token), remindersEnabled: true });
  return true;
}

export async function disableReminders(): Promise<void> {
  const uid = auth().currentUser?.uid;
  if (!uid) return;
  const ref = firestore().doc(`users/${uid}`);
  await ref.update({ remindersEnabled: false });
}

/**
 * Live `users/{uid}`. New profiles start with `remindersEnabled: true` and no tokens, so
 * the toggle counts as on only when the flag is true and a device token is stored.
 */
export function useReminderPreference() {
  const [state, setState] = useState<{
    enabled: boolean;
    status: 'loading' | 'ready' | 'unavailable';
  }>({ enabled: false, status: 'loading' });
  useEffect(() => {
    const uid = auth().currentUser?.uid;
    const unavailable = () => setState({ enabled: false, status: 'unavailable' });
    if (!uid) {
      unavailable();
      return undefined;
    }
    try {
      return firestore()
        .doc(`users/${uid}`)
        .onSnapshot((snapshot) => {
          const data = snapshot.data();
          if (data) setState({ enabled: isReminderOn(data), status: 'ready' });
          else unavailable();
        }, unavailable);
    } catch {
      unavailable();
      return undefined;
    }
  }, []);
  return state;
}

/** While signed in with reminders on, keeps the stored device token current. */
export function useReminderTokenSync(): void {
  useEffect(() => {
    let unsubscribeRefresh: (() => void) | undefined;
    const unsubscribeAuth = auth().onAuthStateChanged((user) => {
      unsubscribeRefresh?.();
      unsubscribeRefresh = undefined;
      if (!user) return;
      let active = true;
      const stopRefresh = messaging().onTokenRefresh((token) => {
        const ref = firestore().doc(`users/${user.uid}`);
        void ref
          .get()
          .then(async (snapshot) => {
            const data = snapshot.data();
            if (!active || !isReminderOn(data)) return;
            // A concurrent opt-out can safely update the preference independently.
            await ref.update(tokenUpdate(data?.fcmTokens, token));
          })
          .catch(() => undefined);
      });
      unsubscribeRefresh = () => {
        active = false;
        stopRefresh();
      };
    });
    return () => {
      unsubscribeRefresh?.();
      unsubscribeAuth();
    };
  }, []);
}
