const assert = require('node:assert/strict');
const { after, beforeEach, test } = require('node:test');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'unit-auth-test-secret';

const User = require('../../models/User');
const originalFindOne = User.findOne;

const {
  protect,
  adminOnly,
  approvedMechanicOnly,
} = require('../../middleware/authMiddleware');

after(() => {
  User.findOne = originalFindOne;
});

beforeEach(() => {
  User.findOne = originalFindOne;
});

const makeQuery = (value) => ({
  select() {
    return this;
  },
  then(resolve, reject) {
    return Promise.resolve(value).then(resolve, reject);
  },
});

const makeResponse = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  return res;
};

const makeRequest = (authorization) => ({
  get(name) {
    return name.toLowerCase() === 'authorization' ? authorization : undefined;
  },
});

test('protect rejects a missing authorization header', async () => {
  const res = makeResponse();
  await protect(makeRequest(undefined), res, () => assert.fail('next should not run'));
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.code, 'AUTH_TOKEN_REQUIRED');
});

test('protect rejects invalid Bearer formats', async () => {
  for (const authorization of ['Basic abc', 'Bearer', 'Bearer abc def']) {
    const res = makeResponse();
    await protect(makeRequest(authorization), res, () => assert.fail('next should not run'));
    assert.equal(res.statusCode, 401);
  }
});

test('protect rejects expired JWT', async () => {
  const token = jwt.sign({ id: 'driver-1' }, process.env.JWT_SECRET, { expiresIn: -1 });
  const res = makeResponse();
  await protect(makeRequest(`Bearer ${token}`), res, () => assert.fail('next should not run'));
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.code, 'AUTH_TOKEN_INVALID');
});

test('protect rejects JWT with invalid signature', async () => {
  const token = jwt.sign({ id: 'driver-1' }, 'different-secret');
  const res = makeResponse();
  await protect(makeRequest(`Bearer ${token}`), res, () => assert.fail('next should not run'));
  assert.equal(res.statusCode, 401);
});

test('protect accepts a valid JWT and loads the database-backed account', async () => {
  User.findOne = () => makeQuery({
    id: 'driver-1',
    email: 'driver@example.invalid',
    role: 'DRIVER',
    isActive: true,
  });
  const token = jwt.sign({ id: 'driver-1', role: 'ADMIN' }, process.env.JWT_SECRET);
  const req = makeRequest(`Bearer ${token}`);
  const res = makeResponse();
  let nextCalled = false;

  await protect(req, res, () => { nextCalled = true; });

  assert.equal(nextCalled, true);
  assert.equal(req.user.role, 'DRIVER');
});

test('adminOnly uses the authenticated database role', () => {
  const res = makeResponse();
  let nextCalled = false;

  adminOnly({ user: { role: 'DRIVER' } }, res, () => { nextCalled = true; });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);

  const allowed = makeResponse();
  adminOnly({ user: { role: 'ADMIN' } }, allowed, () => { nextCalled = true; });
  assert.equal(allowed.statusCode, 200);
});

test('approvedMechanicOnly rejects pending mechanics and allows approved mechanics', async () => {
  User.findOne = () => makeQuery({
    id: 'mechanic-1',
    role: 'MECHANIC',
    isActive: true,
    verificationStatus: 'PENDING',
  });
  const pendingRes = makeResponse();
  await approvedMechanicOnly(
    { user: { id: 'mechanic-1', role: 'MECHANIC' } },
    pendingRes,
    () => assert.fail('next should not run'),
  );
  assert.equal(pendingRes.statusCode, 403);
  assert.equal(pendingRes.body.code, 'MECHANIC_NOT_APPROVED');

  User.findOne = () => makeQuery({
    id: 'mechanic-1',
    role: 'MECHANIC',
    isActive: true,
    verificationStatus: 'APPROVED',
  });
  const approvedRes = makeResponse();
  let nextCalled = false;
  await approvedMechanicOnly(
    { user: { id: 'mechanic-1', role: 'MECHANIC' } },
    approvedRes,
    () => { nextCalled = true; },
  );
  assert.equal(nextCalled, true);
});
