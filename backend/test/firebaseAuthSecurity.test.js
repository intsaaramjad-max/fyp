const assert = require('node:assert/strict');
const Module = require('node:module');
const { after, before, beforeEach, test } = require('node:test');
const express = require('express');
const bcrypt = require('bcryptjs');

process.env.JWT_SECRET = 'firebase-auth-security-tests-only';
process.env.FIREBASE_PROJECT_ID = 'roadrescue-test';
delete process.env.GOOGLE_APPLICATION_CREDENTIALS;

const projectId = process.env.FIREBASE_PROJECT_ID;
const tokenResults = new Map();
const verifyCalls = [];
let adminApp = null;
const firebaseAppMock = {
  applicationDefault: () => ({ type: 'application-default-test-credential' }),
  cert: () => ({ type: 'service-account-test-credential' }),
  getApps: () => (adminApp ? [adminApp] : []),
  initializeApp: (options) => {
    adminApp = { name: 'test-app', options };
    return adminApp;
  },
};
const firebaseAuthMock = {
  getAuth: (app) => ({
    app,
    verifyIdToken: async (token, checkRevoked) => {
      verifyCalls.push({ token, checkRevoked });
      if (!tokenResults.has(token)) {
        const error = new Error('Invalid test token');
        error.code = 'auth/invalid-id-token';
        throw error;
      }
      const result = tokenResults.get(token);
      if (result instanceof Error) throw result;
      return result;
    },
  }),
};

const firebaseAdminPath = require.resolve('../services/firebaseAdmin');
const originalLoad = Module._load;
Module._load = function loadWithFirebaseMocks(request, parent, isMain) {
  if (request === 'firebase-admin/app') return firebaseAppMock;
  if (request === 'firebase-admin/auth') return firebaseAuthMock;
  return originalLoad.call(this, request, parent, isMain);
};
delete require.cache[firebaseAdminPath];
const { FirebaseVerificationError, verifyFirebasePhoneIdToken } = require('../services/firebaseAdmin');
Module._load = originalLoad;

const User = require('../models/User');
const originalFindOne = User.findOne;
const originalSave = User.prototype.save;
const users = [];
User.findOne = async (filter) => users.find((user) => {
  if (filter.email) return user.email === filter.email;
  if (filter.firebaseUid) return user.firebaseUid === filter.firebaseUid;
  if (filter.$or) {
    return filter.$or.some((condition) => {
      if (condition.firebasePhone) return user.firebasePhone === condition.firebasePhone;
      if (condition.phone?.$in) return condition.phone.$in.includes(user.phone);
      return false;
    });
  }
  return false;
}) || null;
User.prototype.save = async function saveToTestMemory() {
  const index = users.findIndex((user) => user.id === this.id);
  if (index === -1) users.push(this);
  else users[index] = this;
  return this;
};

const { authRouter } = require('../routes/api');
const app = express();
app.use(express.json());
app.use('/api/auth', authRouter);

let server;
let baseUrl;

before(async () => {
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/auth`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  User.findOne = originalFindOne;
  User.prototype.save = originalSave;
});

beforeEach(() => {
  users.length = 0;
  tokenResults.clear();
  verifyCalls.length = 0;
});

const makeClaims = (overrides = {}) => {
  const {
    uid = 'firebase-user-1',
    phoneNumber = '+923001234567',
    authTime = Math.floor(Date.now() / 1000) - 30,
    ...claimOverrides
  } = overrides;
  return {
    aud: projectId,
    iss: `https://securetoken.google.com/${projectId}`,
    sub: uid,
    uid,
    phone_number: phoneNumber,
    auth_time: authTime,
    firebase: { sign_in_provider: 'phone', ...claimOverrides.firebase },
    ...claimOverrides,
  };
};

const invalidTokenError = () => {
  const error = new Error('Invalid test token');
  error.code = 'auth/invalid-id-token';
  return error;
};

const post = async (path, body) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
};

async function signupProof(email, uid) {
  const otp = require('../services/EmailOtp');
  let emailCode;
  otp.deliver = async (_, __, code) => { emailCode = code; };
  const proof = await otp.issue(email, 'signup', uid);
  return { ...proof, emailCode };
}
const signupPayload = (idToken) => ({
  idToken,
  fullName: 'Test Driver',
  email: 'test-driver@example.invalid',
  password: 'test-password',
  role: 'DRIVER',
  phone: '+923009999999',
});

const addUser = async (values = {}) => {
  const password = await bcrypt.hash('old-password', 4);
  const user = new User({
    id: 'test-user-1',
    fullName: 'Existing User',
    email: 'existing@example.invalid',
    phone: '+923001234567',
    password,
    role: 'DRIVER',
    ...values,
  });
  users.push(user);
  return user;
};

test('demo-token registration is rejected by Firebase Admin verification', async () => {
  tokenResults.set('demo-firebase-id-token', invalidTokenError());
  const response = await post('/firebase-register', signupPayload('demo-firebase-id-token'));

  assert.equal(response.status, 401);
  assert.equal(users.length, 0);
  assert.deepEqual(verifyCalls, [{ token: 'demo-firebase-id-token', checkRevoked: true }]);
});

test('invalid Firebase token registration is rejected', async () => {
  tokenResults.set('invalid-token', invalidTokenError());
  const response = await post('/firebase-register', signupPayload('invalid-token'));

  assert.equal(response.status, 401);
  assert.equal(users.length, 0);
});

test('registration rejects a missing Firebase token', async () => {
  const response = await post('/firebase-register', signupPayload(undefined));

  assert.equal(response.status, 401);
  assert.equal(users.length, 0);
  assert.equal(verifyCalls.length, 0);
});

test('valid phone claims register with the Firebase phone, not the request phone', async () => {
  tokenResults.set('valid-phone-token', makeClaims());
  const response = await post('/firebase-register', { ...signupPayload('valid-phone-token'), ...await signupProof('test-driver@example.invalid','firebase-user-1') });

  assert.equal(response.status, 201);
  assert.equal(users.length, 1);
  assert.equal(users[0].phone, '+923001234567');
  assert.equal(users[0].firebaseUid, 'firebase-user-1');
  assert.equal(response.body.user.verificationStatus, 'APPROVED');
  assert.deepEqual(verifyCalls, [{ token: 'valid-phone-token', checkRevoked: true }]);
});

test('valid phone claims preserve the mechanic pending-approval workflow', async () => {
  tokenResults.set('valid-mechanic-token', makeClaims({ uid: 'firebase-mechanic' }));
  const response = await post('/firebase-register', {
    ...signupPayload('valid-mechanic-token'),
    ...await signupProof('test-mechanic@example.invalid','firebase-mechanic'),
    email: 'test-mechanic@example.invalid',
    role: 'MECHANIC',
  });

  assert.equal(response.status, 201);
  assert.equal(users[0].verificationStatus, 'PENDING');
});

test('demo-token password recovery is rejected without changing the account', async () => {
  const user = await addUser();
  tokenResults.set('demo-recovery-token', invalidTokenError());
  const response = await post('/firebase-recover-password', {
    idToken: 'demo-recovery-token',
    phone: user.phone,
    newPassword: 'attacker-password',
  });

  assert.equal(response.status, 401);
  assert.equal(await bcrypt.compare('old-password', user.password), true);
});

test('invalid and missing recovery tokens are rejected', async () => {
  tokenResults.set('expired-token', Object.assign(new Error('Expired'), {
    code: 'auth/id-token-expired',
  }));
  const invalid = await post('/firebase-recover-password', {
    idToken: 'expired-token',
    newPassword: 'new-password',
  });
  const missing = await post('/firebase-recover-password', {
    newPassword: 'new-password',
  });

  assert.equal(invalid.status, 401);
  assert.equal(missing.status, 401);
});

test('recovery rejects a verified phone linked to a different Firebase UID', async () => {
  const user = await addUser({ firebaseUid: 'registered-firebase-user' });
  tokenResults.set('wrong-uid-token', makeClaims({ uid: 'attacker-firebase-user' }));
  const response = await post('/firebase-recover-password', {
    idToken: 'wrong-uid-token',
    newPassword: 'attacker-password',
  });

  assert.equal(response.status, 200);
  assert.match(response.body.message, /If the verification details are eligible/);
  assert.equal(await bcrypt.compare('old-password', user.password), true);
});

test('recovery rejects a verified phone that does not match the account', async () => {
  const user = await addUser();
  tokenResults.set('mismatched-phone-token', makeClaims({
    uid: 'another-firebase-user',
    phoneNumber: '+923009876543',
  }));
  const response = await post('/firebase-recover-password', {
    idToken: 'mismatched-phone-token',
    phone: user.phone,
    newPassword: 'attacker-password',
  });

  assert.equal(response.status, 200);
  assert.match(response.body.message, /If the verification details are eligible/);
  assert.equal(await bcrypt.compare('old-password', user.password), true);
});

test('matching verified phone permits recovery without linking a legacy account', async () => {
  const user = await addUser();
  tokenResults.set('matching-phone-token', makeClaims());
  const response = await post('/firebase-recover-password', {
    idToken: 'matching-phone-token',
    newPassword: 'new-password',
  });

  assert.equal(response.status, 200);
  assert.equal(await bcrypt.compare('new-password', user.password), true);
  assert.equal(user.firebaseUid, undefined);
  assert.equal(user.firebasePhone, undefined);
});

test('existing email/password login still returns a JWT session', async () => {
  await addUser();
  const response = await post('/login', {
    email: 'existing@example.invalid',
    password: 'old-password',
  });

  assert.equal(response.status, 200);
  assert.equal(typeof response.body.token, 'string');
  assert.ok(response.body.token.length > 0);
});

test('Firebase verification rejects incorrect audience, issuer, provider, and stale auth', async (t) => {
  const badClaims = [
    ['audience', { aud: 'another-project' }],
    ['issuer', { iss: 'https://securetoken.google.com/another-project' }],
    ['provider', { firebase: { sign_in_provider: 'password' } }],
    ['stale auth', { auth_time: Math.floor(Date.now() / 1000) - 601 }],
    ['future auth', { auth_time: Math.floor(Date.now() / 1000) + 1 }],
  ];

  for (const [label, overrides] of badClaims) {
    await t.test(label, async () => {
      tokenResults.set(`bad-${label}`, makeClaims(overrides));
      await assert.rejects(
        verifyFirebasePhoneIdToken(`bad-${label}`),
        (error) => error instanceof FirebaseVerificationError && error.statusCode === 401,
      );
    });
  }
});

test('missing Firebase Admin configuration fails closed', async () => {
  const originalProjectId = process.env.FIREBASE_PROJECT_ID;
  const originalCredentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  const originalAdminApp = adminApp;

  try {
    delete process.env.FIREBASE_PROJECT_ID;
    await assert.rejects(
      verifyFirebasePhoneIdToken('valid-phone-token'),
      (error) => error instanceof FirebaseVerificationError && error.statusCode === 503,
    );

    process.env.FIREBASE_PROJECT_ID = projectId;
    process.env.GOOGLE_APPLICATION_CREDENTIALS = 'missing-test-service-account.json';
    adminApp = null;
    await assert.rejects(
      verifyFirebasePhoneIdToken('valid-phone-token'),
      (error) => error instanceof FirebaseVerificationError && error.statusCode === 503,
    );
  } finally {
    process.env.FIREBASE_PROJECT_ID = originalProjectId;
    if (originalCredentialsPath === undefined) {
      delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
    } else {
      process.env.GOOGLE_APPLICATION_CREDENTIALS = originalCredentialsPath;
    }
    adminApp = originalAdminApp;
  }
});

test('two-factor login requires a matching phone and consumes the challenge once', async () => {
  const user = await addUser({ privacySettings: { twoFactorEnabled: true } });
  const login = () => post('/login', { email: user.email, password: 'old-password' });
  const challenge = (await login()).body;
  assert.equal(challenge.requiresPhoneVerification, true);
  assert.equal(challenge.token, undefined);
  tokenResults.set('wrong-phone', makeClaims({ phoneNumber: '+923009999999' }));
  const verify = (challengeId, idToken) => post('/login/verify-phone', { challengeId, idToken });
  assert.equal((await verify(challenge.challengeId, 'wrong-phone')).status, 401);
  tokenResults.set('good-phone', makeClaims());
  const next = (await login()).body;
  const session = await verify(next.challengeId, 'good-phone');
  assert.equal(session.status, 200);
  assert.ok(session.body.token);
  assert.equal((await verify(next.challengeId, 'good-phone')).status, 401);
});
