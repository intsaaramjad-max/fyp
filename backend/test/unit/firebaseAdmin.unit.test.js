const assert = require('node:assert/strict');
const Module = require('node:module');
const { after, test } = require('node:test');

process.env.FIREBASE_PROJECT_ID = 'roadrescue-unit-test';
delete process.env.GOOGLE_APPLICATION_CREDENTIALS;

const projectId = process.env.FIREBASE_PROJECT_ID;
const tokenResults = new Map();
const verifyCalls = [];

const firebaseAppMock = {
  applicationDefault: () => ({ type: 'unit-credential' }),
  cert: () => ({ type: 'unit-cert' }),
  getApps: () => [],
  initializeApp: (options) => ({ name: 'unit-app', options }),
};

const firebaseAuthMock = {
  getAuth: (app) => ({
    app,
    verifyIdToken: async (token, checkRevoked) => {
      verifyCalls.push({ token, checkRevoked });
      if (!tokenResults.has(token)) {
        const error = new Error('Invalid token');
        error.code = 'auth/invalid-id-token';
        throw error;
      }
      const result = tokenResults.get(token);
      if (result instanceof Error) throw result;
      return result;
    },
  }),
};

const firebaseAdminPath = require.resolve('../../services/firebaseAdmin');
const originalLoad = Module._load;
Module._load = function loadWithFirebaseMocks(request, parent, isMain) {
  if (request === 'firebase-admin/app') return firebaseAppMock;
  if (request === 'firebase-admin/auth') return firebaseAuthMock;
  return originalLoad.call(this, request, parent, isMain);
};
delete require.cache[firebaseAdminPath];
const {
  FirebaseVerificationError,
  verifyFirebasePhoneIdToken,
} = require('../../services/firebaseAdmin');
Module._load = originalLoad;

after(() => {
  Module._load = originalLoad;
});

const validClaims = (overrides = {}) => ({
  uid: 'firebase-user-1',
  sub: 'firebase-user-1',
  aud: projectId,
  iss: `https://securetoken.google.com/${projectId}`,
  phone_number: '+923001234567',
  auth_time: Math.floor(Date.now() / 1000) - 30,
  firebase: { sign_in_provider: 'phone' },
  ...overrides,
});

test('missing Firebase token is rejected', async () => {
  await assert.rejects(
    verifyFirebasePhoneIdToken(undefined),
    (error) => error instanceof FirebaseVerificationError && error.statusCode === 401,
  );
  assert.equal(verifyCalls.length, 0);
});

test('invalid Firebase token is rejected', async () => {
  tokenResults.set('invalid-token', Object.assign(new Error('Invalid'), {
    code: 'auth/invalid-id-token',
  }));
  await assert.rejects(
    verifyFirebasePhoneIdToken('invalid-token'),
    (error) => error.statusCode === 401,
  );
});

test('revoked Firebase token is rejected', async () => {
  tokenResults.set('revoked-token', Object.assign(new Error('Revoked'), {
    code: 'auth/id-token-revoked',
  }));
  await assert.rejects(
    verifyFirebasePhoneIdToken('revoked-token'),
    (error) => error.statusCode === 401,
  );
});

test('invalid audience is rejected', async () => {
  tokenResults.set('bad-audience', validClaims({ aud: 'another-project' }));
  await assert.rejects(
    verifyFirebasePhoneIdToken('bad-audience'),
    (error) => error.statusCode === 401,
  );
});

test('invalid issuer is rejected', async () => {
  tokenResults.set('bad-issuer', validClaims({
    iss: 'https://securetoken.google.com/another-project',
  }));
  await assert.rejects(
    verifyFirebasePhoneIdToken('bad-issuer'),
    (error) => error.statusCode === 401,
  );
});

test('stale authentication time is rejected', async () => {
  tokenResults.set('stale-auth', validClaims({
    auth_time: Math.floor(Date.now() / 1000) - 601,
  }));
  await assert.rejects(
    verifyFirebasePhoneIdToken('stale-auth'),
    (error) => error.statusCode === 401,
  );
});

test('valid Firebase phone token returns verified UID and phone', async () => {
  tokenResults.set('valid-token', validClaims());
  const verified = await verifyFirebasePhoneIdToken('valid-token');

  assert.deepEqual(verified, {
    uid: 'firebase-user-1',
    phoneNumber: '+923001234567',
  });
  assert.deepEqual(verifyCalls.at(-1), {
    token: 'valid-token',
    checkRevoked: true,
  });
});
