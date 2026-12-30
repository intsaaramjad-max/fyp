const assert = require('node:assert/strict');
const { test } = require('node:test');
const User = require('../../models/User');

const validUser = (overrides = {}) => new User({
  fullName: 'Test User',
  email: 'user@example.invalid',
  phone: '+923001234567',
  password: 'hashed-password',
  role: 'DRIVER',
  ...overrides,
});

test('User requires fullName, email, phone, password, and role', async () => {
  const user = new User({});
  let error;
  try {
    await user.validate();
  } catch (validationError) {
    error = validationError;
  }

  for (const field of ['fullName', 'email', 'phone', 'password', 'role']) {
    assert.equal(Boolean(error?.errors[field]), true);
  }
});

test('User rejects an invalid role', async () => {
  const user = validUser({ role: 'SUPERADMIN' });
  let error;
  try {
    await user.validate();
  } catch (validationError) {
    error = validationError;
  }

  assert.equal(Boolean(error?.errors.role), true);
});

test('User normalizes email to lowercase and trims whitespace', () => {
  const user = validUser({ email: '  TEST.USER@Example.INVALID  ' });

  assert.equal(user.email, 'test.user@example.invalid');
});

test('User defaults mechanic verification to PENDING by schema', () => {
  const mechanic = validUser({ role: 'MECHANIC' });
  assert.equal(mechanic.verificationStatus, 'PENDING');
});

test('User serialization removes password and internal Firebase fields', () => {
  const user = validUser({
    password: 'never-expose-this',
    firebaseUid: 'firebase-user-1',
    firebasePhone: '+923001234567',
  });
  const serialized = user.toJSON();

  assert.equal(Object.hasOwn(serialized, 'password'), false);
  assert.equal(Object.hasOwn(serialized, 'firebaseUid'), false);
  assert.equal(Object.hasOwn(serialized, 'firebasePhone'), false);
});
