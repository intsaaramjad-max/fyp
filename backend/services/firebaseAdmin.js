const fs = require('fs');
const { applicationDefault, cert, getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

class FirebaseVerificationError extends Error {
  constructor(message, statusCode, code) {
    super(message);
    this.name = 'FirebaseVerificationError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * OOP Firebase Admin service for strict phone ID token verification.
 */
class FirebaseAdminService {
  getCredential() {
    const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    if (credentialsPath) {
      if (!fs.existsSync(credentialsPath)) {
        throw new FirebaseVerificationError(
          'Firebase Admin credentials are unavailable.',
          503,
          'firebase-credentials-missing',
        );
      }
      return cert(credentialsPath);
    }
    return applicationDefault();
  }

  hasLocalCredentialsConfigured() {
    const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    if (credentialsPath) {
      return fs.existsSync(credentialsPath);
    }
    return Boolean(
      process.env.FIREBASE_AUTH_EMULATOR_HOST
      || process.env.K_SERVICE
      || process.env.GOOGLE_CLOUD_PROJECT,
    );
  }

  getAuthClient() {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
    if (emulator && (process.env.NODE_ENV !== 'test' || projectId !== 'demo-roadrescue'
      || emulator !== '127.0.0.1:9099')) {
      throw new FirebaseVerificationError('Firebase emulator is restricted to isolated tests.', 503, 'unsafe-emulator');
    }
    if (!projectId) {
      throw new FirebaseVerificationError(
        'Firebase Admin project configuration is missing.',
        503,
        'firebase-config-missing',
      );
    }

    const existingApp = getApps().find((app) => app.options.projectId === projectId);
    const app = existingApp || initializeApp({
      credential: this.getCredential(),
      projectId,
    });
    return getAuth(app);
  }

  async verifyPhoneIdToken(idToken) {
    if (typeof idToken !== 'string' || !idToken.trim()) {
      throw new FirebaseVerificationError('A Firebase ID token is required.', 401, 'token-missing');
    }

    let claims;
    try {
      claims = await this.getAuthClient().verifyIdToken(idToken.trim(), true);
    } catch (error) {
      if (error instanceof FirebaseVerificationError) throw error;
      const invalidTokenCodes = new Set([
        'auth/argument-error',
        'auth/id-token-expired',
        'auth/id-token-revoked',
        'auth/invalid-id-token',
        'auth/user-disabled',
        'auth/user-not-found',
      ]);
      const invalidToken = invalidTokenCodes.has(error.code);
      throw new FirebaseVerificationError(
        invalidToken
          ? 'Firebase phone verification could not be validated.'
          : 'Firebase phone verification is temporarily unavailable.',
        invalidToken ? 401 : 503,
        invalidToken ? 'firebase-token-invalid' : 'firebase-verification-unavailable',
      );
    }

    const phoneNumber = claims?.phone_number;
    const signInProvider = claims?.firebase?.sign_in_provider;
    const authTime = claims?.auth_time;
    const nowSeconds = Math.floor(Date.now() / 1000);
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const validIdentityClaims = claims !== null
      && typeof claims === 'object'
      && typeof claims.uid === 'string'
      && claims.uid.length > 0
      && claims.uid.length <= 128
      && claims.sub === claims.uid
      && claims.aud === projectId
      && claims.iss === `https://securetoken.google.com/${projectId}`;
    const freshAuthentication = Number.isSafeInteger(authTime)
      && authTime <= nowSeconds
      && nowSeconds - authTime <= 10 * 60;

    if (
      !validIdentityClaims
      || typeof phoneNumber !== 'string'
      || !/^\+[1-9]\d{7,14}$/.test(phoneNumber)
      || signInProvider !== 'phone'
      || !freshAuthentication
    ) {
      throw new FirebaseVerificationError(
        'A recent Firebase phone verification is required.',
        401,
        'firebase-phone-claim-invalid',
      );
    }

    return { uid: claims.uid, phoneNumber };
  }

  init() {
    try {
      if (!this.hasLocalCredentialsConfigured()) {
        return {
          success: false,
          error: 'Set GOOGLE_APPLICATION_CREDENTIALS to a Firebase service-account JSON file for phone registration/recovery.',
        };
      }
      const auth = this.getAuthClient();
      return { success: true, appName: auth.app.name, projectId: process.env.FIREBASE_PROJECT_ID };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }
}

const firebaseAdminService = new FirebaseAdminService();

module.exports = {
  FirebaseAdminService,
  FirebaseVerificationError,
  verifyFirebasePhoneIdToken: (idToken) => firebaseAdminService.verifyPhoneIdToken(idToken),
  initFirebaseAdmin: () => firebaseAdminService.init(),
};
