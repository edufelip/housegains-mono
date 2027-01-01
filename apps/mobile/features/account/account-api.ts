// Account callables and sign-out. Inputs match apps/firebase/functions/src/store.ts.
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';
import messaging from '@react-native-firebase/messaging';
import { isAvailableAsync as appleSignInAvailable } from 'expo-apple-authentication';
import { Platform } from 'react-native';
import { requestAppleCredential } from '@/features/auth/apple-credential';
import { callFunction } from '@/features/firebase';
import { firebaseEmulatorsEnabled } from '@/features/firebase/emulator-mode';
import { reportReasonText } from './account-rules';
import type { ReportKind, ReportReason } from './account-rules';

export function leaveHousehold(householdId: string): Promise<unknown> {
  return callFunction('leaveHousehold', { householdId });
}

export function removeMember(householdId: string, uid: string): Promise<unknown> {
  return callFunction('removeMember', { householdId, uid });
}

export function reportContent(input: {
  householdId: string;
  kind: ReportKind;
  targetId: string;
  reason: ReportReason;
  note: string;
}): Promise<unknown> {
  return callFunction('reportContent', {
    householdId: input.householdId,
    kind: input.kind,
    targetId: input.targetId,
    reason: reportReasonText(input.reason, input.note),
  });
}

function requireCurrentUser(uid: string) {
  const user = auth().currentUser;
  if (!user || user.uid !== uid) {
    throw Object.assign(new Error('Account changed during deletion.'), { code: 'unauthenticated' });
  }
  return user;
}

function appleDeletionError() {
  return Object.assign(new Error('Confirm deletion with the linked Apple account.'), {
    code: 'apple-deletion',
  });
}

/** Keep Apple's single-use code on the device. Never switch users to confirm deletion. */
export async function deleteAccount(uid: string): Promise<void> {
  const user = requireCurrentUser(uid);
  const linked = user.providerData.find((provider) => provider.providerId === 'apple.com');
  if (linked) {
    if (Platform.OS !== 'ios' || !(await appleSignInAvailable())) throw appleDeletionError();
    const { apple, credential } = await requestAppleCredential([]);
    if (!apple.authorizationCode || !linked.uid || apple.user !== linked.uid) {
      throw appleDeletionError();
    }
    const result = await requireCurrentUser(uid).reauthenticateWithCredential(credential);
    if (result.user.uid !== uid) throw appleDeletionError();
    requireCurrentUser(uid);
    await auth().revokeToken(apple.authorizationCode);
  }
  requireCurrentUser(uid);
  await callFunction('deleteAccount', {});
  if (auth().currentUser?.uid === uid) await auth().signOut();
}

/** Drops this device's push token first (best effort), then signs out. */
export async function signOut(): Promise<void> {
  const uid = auth().currentUser?.uid;
  if (uid && !firebaseEmulatorsEnabled) {
    void messaging()
      .getToken()
      .then((token) =>
        firestore()
          .doc(`users/${uid}`)
          .update({ fcmTokens: firestore.FieldValue.arrayRemove(token) }),
      )
      .catch(() => undefined);
    void messaging()
      .deleteToken()
      .catch(() => undefined);
  }
  await auth().signOut();
}
