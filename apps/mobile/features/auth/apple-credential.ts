import auth from '@react-native-firebase/auth';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { createRawNonce, hashNonce } from './nonce';

/** Each Apple sheet needs its own nonce. Only initial sign-in requests profile scopes. */
export async function requestAppleCredential(
  requestedScopes: AppleAuthentication.AppleAuthenticationScope[],
) {
  const rawNonce = createRawNonce(Crypto.randomUUID());
  const apple = await AppleAuthentication.signInAsync({
    requestedScopes,
    nonce: await hashNonce(rawNonce, (value) =>
      Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value),
    ),
  });
  if (!apple.identityToken) throw new Error('Apple sign-in returned no identity token.');
  return {
    apple,
    credential: auth.AppleAuthProvider.credential(apple.identityToken, rawNonce),
  };
}
