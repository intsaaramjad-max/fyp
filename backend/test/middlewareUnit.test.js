const assert = require('node:assert/strict');
const { test, describe, beforeEach, after } = require('node:test');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'middleware-unit-tests-secret-key-12345';
const { protect, adminOnly, approvedMechanicOnly, JWT_SECRET } = require('../middleware/authMiddleware');
const errorHandler = require('../middleware/errorMiddleware');
const User = require('../models/User');

const originalUserFindOne = User.findOne;
let mockUserDb = [];

const mockFindOne = (filter) => ({
  select: async () => {
    return mockUserDb.find((u) => u.id === filter.id) || null;
  },
});

describe('authMiddleware: protect()', () => {
  beforeEach(() => {
    mockUserDb = [];
    User.findOne = mockFindOne;
  });

  after(() => {
    User.findOne = originalUserFindOne;
  });

  const createMockRes = () => {
    const res = {
      statusCode: null,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(data) {
        this.body = data;
        return this;
      },
    };
    return res;
  };

  test('rejects request with missing authorization header (401 AUTH_TOKEN_REQUIRED)', async () => {
    const req = { get: () => undefined };
    const res = createMockRes();
    let nextCalled = false;

    await protect(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.code, 'AUTH_TOKEN_REQUIRED');
  });

  test('rejects request with non-Bearer authorization header (401 AUTH_TOKEN_REQUIRED)', async () => {
    const req = { get: () => 'Basic dXNlcjpwYXNz' };
    const res = createMockRes();
    let nextCalled = false;

    await protect(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.code, 'AUTH_TOKEN_REQUIRED');
  });

  test('rejects request with forged / invalid signature JWT (401 AUTH_TOKEN_INVALID)', async () => {
    const forgedToken = jwt.sign({ id: 'USR-1', role: 'DRIVER' }, 'wrong-secret');
    const req = { get: () => `Bearer ${forgedToken}` };
    const res = createMockRes();
    let nextCalled = false;

    await protect(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.code, 'AUTH_TOKEN_INVALID');
  });

  test('rejects request with expired JWT (401 AUTH_TOKEN_INVALID)', async () => {
    const expiredToken = jwt.sign({ id: 'USR-1', role: 'DRIVER' }, JWT_SECRET, { expiresIn: -10 });
    const req = { get: () => `Bearer ${expiredToken}` };
    const res = createMockRes();
    let nextCalled = false;

    await protect(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.code, 'AUTH_TOKEN_INVALID');
  });

  test('rejects token with missing identity claim id (401 AUTH_IDENTITY_INVALID)', async () => {
    const noIdToken = jwt.sign({ role: 'DRIVER' }, JWT_SECRET);
    const req = { get: () => `Bearer ${noIdToken}` };
    const res = createMockRes();
    let nextCalled = false;

    await protect(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.code, 'AUTH_IDENTITY_INVALID');
  });

  test('rejects request when user does not exist in database (401 AUTH_ACCOUNT_UNAVAILABLE)', async () => {
    const validToken = jwt.sign({ id: 'USR-NON-EXISTENT', role: 'DRIVER' }, JWT_SECRET);
    const req = { get: () => `Bearer ${validToken}` };
    const res = createMockRes();
    let nextCalled = false;

    await protect(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.code, 'AUTH_ACCOUNT_UNAVAILABLE');
  });

  test('rejects request when user isActive is false (401 AUTH_ACCOUNT_UNAVAILABLE)', async () => {
    mockUserDb.push({
      id: 'USR-INACTIVE',
      email: 'inactive@example.com',
      role: 'DRIVER',
      isActive: false,
    });
    const validToken = jwt.sign({ id: 'USR-INACTIVE', role: 'DRIVER' }, JWT_SECRET);
    const req = { get: () => `Bearer ${validToken}` };
    const res = createMockRes();
    let nextCalled = false;

    await protect(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.code, 'AUTH_ACCOUNT_UNAVAILABLE');
  });

  test('accepts valid active user, sets req.user and calls next()', async () => {
    mockUserDb.push({
      id: 'USR-VALID-1',
      email: 'driver@example.com',
      role: 'DRIVER',
      isActive: true,
      verificationStatus: 'APPROVED',
    });
    const validToken = jwt.sign({ id: 'USR-VALID-1', role: 'DRIVER' }, JWT_SECRET);
    const req = { get: () => `Bearer ${validToken}` };
    const res = createMockRes();
    let nextCalled = false;

    await protect(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, true);
    assert.equal(req.user.id, 'USR-VALID-1');
    assert.equal(req.user.role, 'DRIVER');
    assert.equal(req.user.email, 'driver@example.com');
  });
});

describe('authMiddleware: adminOnly()', () => {
  const createMockRes = () => ({
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
  });

  test('rejects non-admin role (DRIVER) with 403 FORBIDDEN_ADMIN_ONLY', () => {
    const req = { user: { id: 'DRV-1', role: 'DRIVER' } };
    const res = createMockRes();
    let nextCalled = false;

    adminOnly(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, 'FORBIDDEN_ADMIN_ONLY');
  });

  test('rejects non-admin role (MECHANIC) with 403 FORBIDDEN_ADMIN_ONLY', () => {
    const req = { user: { id: 'MEC-1', role: 'MECHANIC' } };
    const res = createMockRes();
    let nextCalled = false;

    adminOnly(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, 'FORBIDDEN_ADMIN_ONLY');
  });

  test('allows ADMIN role and calls next()', () => {
    const req = { user: { id: 'ADM-1', role: 'ADMIN' } };
    const res = createMockRes();
    let nextCalled = false;

    adminOnly(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, true);
  });
});

describe('authMiddleware: approvedMechanicOnly()', () => {
  beforeEach(() => {
    mockUserDb = [];
    User.findOne = mockFindOne;
  });

  after(() => {
    User.findOne = originalUserFindOne;
  });

  const createMockRes = () => ({
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
  });

  test('rejects non-mechanic role with 403 FORBIDDEN_MECHANIC_ONLY', async () => {
    const req = { user: { id: 'DRV-1', role: 'DRIVER' } };
    const res = createMockRes();
    let nextCalled = false;

    await approvedMechanicOnly(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, 'FORBIDDEN_MECHANIC_ONLY');
  });

  test('rejects mechanic with PENDING verificationStatus (403 MECHANIC_NOT_APPROVED)', async () => {
    mockUserDb.push({
      id: 'MEC-PENDING',
      role: 'MECHANIC',
      isActive: true,
      verificationStatus: 'PENDING',
    });
    const req = { user: { id: 'MEC-PENDING', role: 'MECHANIC' } };
    const res = createMockRes();
    let nextCalled = false;

    await approvedMechanicOnly(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, 'MECHANIC_NOT_APPROVED');
  });

  test('allows mechanic with APPROVED verificationStatus and isActive true', async () => {
    mockUserDb.push({
      id: 'MEC-APPROVED',
      role: 'MECHANIC',
      isActive: true,
      verificationStatus: 'APPROVED',
    });
    const req = { user: { id: 'MEC-APPROVED', role: 'MECHANIC' } };
    const res = createMockRes();
    let nextCalled = false;

    await approvedMechanicOnly(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, true);
  });
});

describe('errorMiddleware: errorHandler()', () => {
  const createMockRes = () => ({
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
  });

  test('formats 400 Bad Request error as safe JSON with code INVALID_REQUEST', () => {
    const err = new SyntaxError('Unexpected token in JSON');
    err.status = 400;
    const res = createMockRes();

    errorHandler(err, {}, res, () => {});

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, 'INVALID_REQUEST');
    assert.equal(res.body.message, 'Request body is malformed.');
  });

  test('formats 413 Payload Too Large error as safe JSON with code REQUEST_TOO_LARGE', () => {
    const err = new Error('entity too large');
    err.status = 413;
    const res = createMockRes();

    errorHandler(err, {}, res, () => {});

    assert.equal(res.statusCode, 413);
    assert.equal(res.body.code, 'REQUEST_TOO_LARGE');
    assert.equal(res.body.message, 'Request body is too large.');
  });

  test('formats generic internal error with 500 INTERNAL_ERROR', () => {
    const err = new Error('Database crash');
    const res = createMockRes();

    errorHandler(err, {}, res, () => {});

    assert.equal(res.statusCode, 500);
    assert.equal(res.body.code, 'INTERNAL_ERROR');
    assert.equal(res.body.message, 'Internal server error.');
  });
});
