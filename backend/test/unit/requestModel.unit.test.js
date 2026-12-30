const assert = require('node:assert/strict');
const { test } = require('node:test');
const Request = require('../../models/Request');

const validRequest = (overrides = {}) => new Request({
  driverId: 'driver-1',
  serviceType: 'Flat tire',
  location: { address: 'Lahore' },
  ...overrides,
});

test('Request requires driverId, serviceType, and location', async () => {
  const request = new Request({});
  let error;
  try {
    await request.validate();
  } catch (validationError) {
    error = validationError;
  }

  for (const field of ['driverId', 'serviceType', 'location']) {
    assert.equal(Boolean(error?.errors[field]), true);
  }
});

test('Request defaults to PENDING status', () => {
  const request = validRequest();
  assert.equal(request.status, 'PENDING');
  assert.equal(request.securityFee, 0);
  assert.equal(request.totalAmount, 0);
  assert.equal(request.paymentStatus, 'UNPAID');
});

test('Request rejects invalid payment status values', async () => {
  const request = validRequest({ paymentStatus: 'REFUNDED' });
  let error;
  try {
    await request.validate();
  } catch (validationError) {
    error = validationError;
  }

  assert.equal(Boolean(error?.errors.paymentStatus), true);
});

test('Request rejects invalid status values', async () => {
  const request = validRequest({ status: 'REFUNDED' });
  let error;
  try {
    await request.validate();
  } catch (validationError) {
    error = validationError;
  }

  assert.equal(Boolean(error?.errors.status), true);
});

test('Request accepts every existing valid status', async () => {
  for (const status of ['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']) {
    const request = validRequest({ status });
    await request.validate();
  }
});

test('Request serialization removes internal Mongoose fields', () => {
  const serialized = validRequest().toJSON();

  assert.equal(Object.hasOwn(serialized, '_id'), false);
  assert.equal(Object.hasOwn(serialized, '__v'), false);
  assert.equal(serialized.status, 'PENDING');
});
