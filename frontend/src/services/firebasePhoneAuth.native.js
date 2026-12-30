// Native Firebase Phone Auth — uses @react-native-firebase/auth
// Works on Android (Play Integrity) and iOS (APNs silent push)
// No visible reCAPTCHA widget needed on native
import { Platform } from 'react-native';
import { getAuth, signInWithPhoneNumber, getIdToken, signOut } from '@react-native-firebase/auth';

export const getFirebaseAuth = getAuth;

// Use the isolated demo project without changing the installed app's native Firebase project.
async function localAuth(action, body) {
  if (!__DEV__ || process.env.EXPO_PUBLIC_AUTH_EMULATOR !== '1' ||
      process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID !== 'demo-roadrescue') {
    throw new Error('Only the local demo project can use the authentication emulator.');
  }
  const host = Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1';
  const response = await fetch('http://' + host + ':9099/identitytoolkit.googleapis.com/v1/accounts:' +
    action + '?key=demo-key', {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
  });
  if (!response.ok) throw new Error('Phone verification failed. Check the demo code or request a new one.');
  return response.json();
}

// Not used on native — reCAPTCHA is handled invisibly by the native SDK
export const createPhoneRecaptcha = () => null;

export const requestPhoneCode = async (phoneNumber) => {
  const normalized = String(phoneNumber || '').replace(/[\s()-]/g, '');
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    throw new Error('Enter a valid phone number in international format, e.g. +923001234567.');
  }
  if (__DEV__ && process.env.EXPO_PUBLIC_AUTH_EMULATOR === '1') {
    const { sessionInfo } = await localAuth('sendVerificationCode', { phoneNumber: normalized });
    return { sessionInfo };
  }
  // Returns a ConfirmationResult — same interface as the web signInWithPhoneNumber
  return signInWithPhoneNumber(getAuth(), normalized);
};

export const getVerifiedPhoneIdToken = async (confirmation, code) => {
  const normalizedCode = String(code || '').trim();
  if (!/^\d{6}$/.test(normalizedCode)) {
    throw new Error('Enter the six-digit verification code.');
  }
  if (__DEV__ && process.env.EXPO_PUBLIC_AUTH_EMULATOR === '1') {
    const { idToken } = await localAuth('signInWithPhoneNumber', {
      sessionInfo:confirmation.sessionInfo, code:normalizedCode,
    });
    if (!idToken) throw new Error('Phone verification was not completed.');
    return idToken;
  }
  const result = await confirmation.confirm(normalizedCode);
  // Get Firebase ID token — same format accepted by the backend
  if (!result?.user) throw new Error('Phone verification was not completed.');
  try {
    return await getIdToken(result.user);
  } finally {
    await signOut(getAuth());
  }
};

export const getFirebasePhoneErrorMessage = (error) => {
  const messages = {
    'auth/invalid-phone-number': 'Enter a valid phone number with country code.',
    'auth/invalid-verification-code': 'That verification code is incorrect. Check it and try again.',
    'auth/code-expired': 'That verification code has expired. Request a new code.',
    'auth/session-expired': 'The verification session expired. Request a new code.',
    'auth/too-many-requests': 'Too many attempts. Wait a while before trying again.',
    'auth/quota-exceeded': 'SMS quota has been reached. Try again later.',
    'auth/missing-phone-number': 'Enter a phone number before requesting a code.',
    'auth/operation-not-allowed': 'Phone sign-in is not enabled in Firebase Console.',
    'auth/app-not-authorized': 'This app is not authorized in Firebase Authentication settings.',
  };
  return messages[error?.code] || error?.message || 'Phone verification failed. Please try again.';
};
