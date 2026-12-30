const assert = require('node:assert/strict');
const { test } = require('node:test');
const Feedback = require('../../models/Feedback');

const validFeedback = (overrides = {}) => new Feedback({
  requestId: 'request-1',
  mechanicId: 'mechanic-1',
  driverId: 'driver-1',
  rating: 5,
  serviceType: 'Flat tire',
  ...overrides,
});

test('Feedback requires requestId, mechanicId, driverId, rating, and serviceType', async () => {
  const feedback = new Feedback({});
  let error;
  try {
    await feedback.validate();
  } catch (validationError) {
    error = validationError;
  }

  for (const field of ['requestId', 'mechanicId', 'driverId', 'rating', 'serviceType']) {
    assert.equal(Boolean(error?.errors[field]), true);
  }
});

test('Feedback accepts minimum rating 1', async () => {
  const feedback = validFeedback({ rating: 1 });
  await feedback.validate();
});

test('Feedback accepts maximum rating 5', async () => {
  const feedback = validFeedback({ rating: 5 });
  await feedback.validate();
});

test('Feedback rejects ratings below 1 and above 5', async () => {
  for (const rating of [0, 6]) {
    const feedback = validFeedback({ rating });
    let error;
    try {
      await feedback.validate();
    } catch (validationError) {
      error = validationError;
    }
    assert.equal(Boolean(error?.errors.rating), true);
  }
});

test('Feedback rejects non-numeric ratings', async () => {
  const feedback = validFeedback({ rating: 'excellent' });
  let error;
  try {
    await feedback.validate();
  } catch (validationError) {
    error = validationError;
  }
  assert.equal(Boolean(error?.errors.rating), true);
});
