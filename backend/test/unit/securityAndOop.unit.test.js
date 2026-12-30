const assert = require('node:assert/strict');
const { test } = require('node:test');
const Validator = require('../../core/Validator');
const { RateLimiter, SecurityMiddleware } = require('../../middleware/SecurityMiddleware');
const { ValidationError } = require('../../core/AppError');

test('Validator.sanitizeInput removes prototype pollution and NoSQL $ operators', () => {
  const malicious = JSON.parse(
    '{"email":"user@example.com","password":{"$ne":""},"__proto__":{"isAdmin":true},"nested":{"$gt":0,"ok":"yes"}}',
  );
  const clean = Validator.sanitizeInput(malicious);

  assert.equal(clean.email, 'user@example.com');
  assert.deepEqual(clean.password, {});
  assert.deepEqual(clean.nested, { ok: 'yes' });
  assert.equal(Object.hasOwn(clean, '__proto__'), false);
  assert.equal(({}).isAdmin, undefined);
});

test('Validator.hasValidFileSignature verifies magic bytes for JPEG, PNG, WebP, and PDF', () => {
  assert.equal(Validator.hasValidFileSignature(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'), true);
  assert.equal(Validator.hasValidFileSignature(Buffer.from('not-a-jpeg'), 'image/jpeg'), false);
  assert.equal(Validator.hasValidFileSignature(Buffer.from([0x89, 0x50, 0x4e, 0x47]), 'image/png'), true);
  assert.equal(Validator.hasValidFileSignature(Buffer.from('%PDF-1.7'), 'application/pdf'), true);
  assert.equal(Validator.hasValidFileSignature(Buffer.from('<script>alert(1)</script>'), 'application/pdf'), false);
});

test('RateLimiter blocks requests exceeding window threshold', () => {
  const limiter = new RateLimiter({ windowMs: 60_000, maxRequests: 2, keyPrefix: 'test' });
  assert.equal(limiter.consume('127.0.0.1').allowed, true);
  assert.equal(limiter.consume('127.0.0.1').allowed, true);
  const third = limiter.consume('127.0.0.1');
  assert.equal(third.allowed, false);
  assert.ok(third.retryAfterSeconds >= 1);
});

test('SecurityMiddleware sets defensive HTTP headers', () => {
  const headers = {};
  const res = { set: (obj) => Object.assign(headers, obj) };
  let nextCalled = false;
  SecurityMiddleware.securityHeaders()({ secure: false, get: () => '' }, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['X-Frame-Options'], 'DENY');
  assert.equal(headers['Content-Security-Policy'], "default-src 'none'; frame-ancestors 'none'");
});

test('AppError subclasses expose operational HTTP statuses', () => {
  const err = new ValidationError('Invalid input', 'BAD_INPUT');
  assert.equal(err.status, 400);
  assert.equal(err.code, 'BAD_INPUT');
  assert.equal(err.isOperational, true);
});

test('RequestService.calculateDistanceKm computes Haversine distance accurately', () => {
  const RequestService = require('../../services/RequestService');
  const same = RequestService.calculateDistanceKm(31.5204, 74.3587, 31.5204, 74.3587);
  const lahoreToGujranwala = RequestService.calculateDistanceKm(31.5204, 74.3587, 32.1877, 74.1945);
  assert.equal(same, 0);
  assert.ok(lahoreToGujranwala > 65 && lahoreToGujranwala < 85);
});

test('AuthGuard rejects JWT when tokenVersion has been incremented (session revoked)', async () => {
  process.env.JWT_SECRET = 'unit-test-secret-revocation';
  const jwt = require('jsonwebtoken');
  const User = require('../../models/User');
  const { AuthGuard } = require('../../middleware/authMiddleware');
  const origFindOne = User.findOne;
  User.findOne = () => ({
    select: async () => ({
      id: 'drv-rev-1',
      email: 'rev@test.com',
      role: 'DRIVER',
      isActive: true,
      tokenVersion: 2,
    }),
  });

  try {
    const guard = new AuthGuard('unit-test-secret-revocation');
    const staleToken = jwt.sign({ id: 'drv-rev-1', role: 'DRIVER', tv: 1 }, 'unit-test-secret-revocation');
    const req = { get: () => `Bearer ${staleToken}` };
    let statusCode = 200;
    let body = null;
    const res = {
      status(code) { statusCode = code; return this; },
      json(data) { body = data; return this; },
    };
    let nextCalled = false;
    await guard.protect()(req, res, () => { nextCalled = true; });
    assert.equal(nextCalled, false);
    assert.equal(statusCode, 401);
    assert.equal(body.code, 'AUTH_TOKEN_REVOKED');
  } finally {
    User.findOne = origFindOne;
  }
});

test('ProfileService.uploadAvatar rejects invalid magic bytes and saves valid PNG safely', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const ProfileService = require('../../services/ProfileService');
  const User = require('../../models/User');

  const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'rr-avatar-test-'));
  const origFindOne = User.findOne;
  let savedRecord = null;
  User.findOne = async () => ({
    id: 'drv-avatar-1',
    avatarFilename: null,
    save: async function () { savedRecord = this; },
  });

  try {
    const service = new ProfileService(tempDir);

    await assert.rejects(
      () => service.uploadAvatar('drv-avatar-1', {
        mimetype: 'image/png',
        buffer: Buffer.from('not-a-real-png'),
      }),
      (err) => err instanceof ValidationError,
    );

    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const result = await service.uploadAvatar('drv-avatar-1', {
      mimetype: 'image/png',
      buffer: pngHeader,
    });

    assert.match(result.profileImage, /^\/api\/profile\/avatar\/drv-avatar-1\?v=\d+$/);
    assert.ok(savedRecord.avatarFilename);
    assert.equal(result.user.avatarFilename, undefined);
    assert.equal(fs.existsSync(path.join(tempDir, savedRecord.avatarFilename)), true);
  } finally {
    User.findOne = origFindOne;
    await fs.promises.rm(tempDir, { recursive: true, force: true });
  }
});

test('ProfileService.getAvatarPath blocks path traversal filenames', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const ProfileService = require('../../services/ProfileService');
  const User = require('../../models/User');
  const { NotFoundError } = require('../../core/AppError');

  const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'rr-avatar-path-'));
  const origFindOne = User.findOne;
  User.findOne = () => ({
    select: async () => ({
      id: 'drv-path-1',
      avatarFilename: '../secret.txt',
    }),
  });

  try {
    const service = new ProfileService(tempDir);
    await assert.rejects(
      () => service.getAvatarPath('drv-path-1'),
      (err) => err instanceof NotFoundError,
    );
  } finally {
    User.findOne = origFindOne;
    await fs.promises.rm(tempDir, { recursive: true, force: true });
  }
});

test('AuthService.logout and deactivateOwnAccount revoke sessions cleanly', async () => {
  const bcrypt = require('bcryptjs');
  const AuthService = require('../../services/AuthService');
  const User = require('../../models/User');
  const { AuthorizationError } = require('../../core/AppError');

  const origFindOne = User.findOne;
  const hash = await bcrypt.hash('SecretPass123!', 4);
  const driverUser = {
    id: 'drv-logout-1',
    role: 'DRIVER',
    password: hash,
    isActive: true,
    tokenVersion: 1,
    save: async () => {},
  };

  try {
    const authService = new AuthService();

    User.findOne = async () => driverUser;
    const logoutRes = await authService.logout('drv-logout-1');
    assert.match(logoutRes.message, /revoked/i);
    assert.equal(driverUser.tokenVersion, 2);

    await assert.rejects(
      () => authService.deactivateOwnAccount('drv-logout-1', 'WrongPass'),
      (err) => err instanceof ValidationError,
    );

    const deactivateRes = await authService.deactivateOwnAccount('drv-logout-1', 'SecretPass123!');
    assert.match(deactivateRes.message, /deactivated/i);
    assert.equal(driverUser.isActive, false);
    assert.equal(driverUser.tokenVersion, 3);

    User.findOne = async () => ({ id: 'adm-1', role: 'ADMIN', password: hash, isActive: true });
    await assert.rejects(
      () => authService.deactivateOwnAccount('adm-1', 'SecretPass123!'),
      (err) => err instanceof AuthorizationError,
    );
  } finally {
    User.findOne = origFindOne;
  }
});
