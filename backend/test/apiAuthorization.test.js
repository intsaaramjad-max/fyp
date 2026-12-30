const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { after, before, beforeEach, test } = require('node:test');
const path = require('node:path');
const express = require('express');
const jwt = require('jsonwebtoken');
const errorHandler = require('../middleware/errorMiddleware');

process.env.JWT_SECRET = 'api-authorization-tests-only';

const User = require('../models/User');
const Request = require('../models/Request');
const Feedback = require('../models/Feedback');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const connectDB = require('../config/db');
const originalMongoUri = process.env.MONGODB_URI;
const originalMethods = {
  userFindOne: User.findOne,
  requestFind: Request.find,
  requestFindOne: Request.findOne,
  requestFindOneAndUpdate: Request.findOneAndUpdate,
  requestSave: Request.prototype.save,
  feedbackFindOne: Feedback.findOne,
  feedbackSave: Feedback.prototype.save,
  messageSave: Message.prototype.save,
  notificationSave: Notification.prototype.save,
};

const users = [];
const requests = [];
const feedbacks = [];
const messages = [];
const notifications = [];
const uploadedFilenames = [];
const socketEvents = [];
const uploadDirectory = path.join(__dirname, '..', 'uploads');
let lastRequestUpdateFilter;

const matches = (record, filter) => Object.entries(filter).every(([key, value]) => {
  if (value && Object.hasOwn(value, '$ne')) return ![record[key]].flat().includes(value.$ne);
  if (value && typeof value === 'object' && Array.isArray(value.$in)) {
    return value.$in.includes(record[key]);
  }
  return record[key] === value;
});

const query = (value) => ({
  select: async () => value,
  sort: () => query(value),
  limit: () => query(value),
  then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
});

const originalUserFind = User.find;
User.find = (filter) => query(users.filter((user) => matches(user, filter)));
User.findOne = (filter) => query(users.find((user) => matches(user, filter)) || null);
Request.find = (filter) => query(requests.filter((request) => matches(request, filter)));
Request.findOne = async (filter) => requests.find((request) => matches(request, filter)) || null;
Request.prototype.save = async function saveRequest() {
  requests.push(this);
  return this;
};
Request.findOneAndUpdate = async (filter, update) => {
  lastRequestUpdateFilter = filter;
  const request = requests.find((entry) => matches(entry, filter));
  if (!request) return null;
  Object.assign(request, update.$set);
  return request;
};
Feedback.findOne = async (filter) => feedbacks.find((entry) => matches(entry, filter)) || null;
Feedback.prototype.save = async function saveFeedback() {
  feedbacks.push(this);
  return this;
};
Message.prototype.save = async function saveMessage() {
  messages.push(this);
  return this;
};
Notification.prototype.save = async function saveNotification() {
  notifications.push(this);
  return this;
};

const {
  requestRouter,
  feedbackRouter,
  chatRouter,
  profileRouter,
  authRouter,
  paymentRouter,
  adminRouter,
} = require('../routes/api');
const app = express();
app.use(express.json());
app.set('io', {
  to(room) {
    return {
      emit(event, payload) {
        socketEvents.push({ room, event, payload });
      },
    };
  },
});
app.use('/api/requests', requestRouter);
app.use('/api/feedback', feedbackRouter);
app.use('/api/chat', chatRouter);
app.use('/api/profile', profileRouter);
app.use('/api/auth', authRouter);
app.use('/api/payments', paymentRouter);
app.use('/api/admin', adminRouter);

let server;
let baseUrl;

before(async () => {
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  await Promise.all(uploadedFilenames.map((filename) => (
    fs.unlink(path.join(uploadDirectory, filename)).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    })
  )));
  User.findOne = originalMethods.userFindOne;
  User.find = originalUserFind;
  Request.find = originalMethods.requestFind;
  Request.findOne = originalMethods.requestFindOne;
  Request.findOneAndUpdate = originalMethods.requestFindOneAndUpdate;
  Request.prototype.save = originalMethods.requestSave;
  Feedback.findOne = originalMethods.feedbackFindOne;
  Feedback.prototype.save = originalMethods.feedbackSave;
  Message.prototype.save = originalMethods.messageSave;
  Notification.prototype.save = originalMethods.notificationSave;
  if (originalMongoUri === undefined) delete process.env.MONGODB_URI;
  else process.env.MONGODB_URI = originalMongoUri;
});

beforeEach(() => {
  users.length = 0;
  requests.length = 0;
  feedbacks.length = 0;
  messages.length = 0;
  notifications.length = 0;
  socketEvents.length = 0;
  lastRequestUpdateFilter = undefined;
});

test('missing MongoDB configuration prevents database startup', async () => {
  delete process.env.MONGODB_URI;
  await assert.rejects(connectDB(), /MONGODB_URI must be configured/);
});

const tokenFor = (id, role) => jwt.sign(
  { id, role, email: `${id}@example.invalid` },
  process.env.JWT_SECRET,
);

const requestAs = async (method, path, token, body) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
};

const addRequest = (overrides = {}) => {
  const request = {
    id: 'request-1',
    driverId: 'driver-1',
    serviceType: 'Tire repair',
    status: 'PENDING',
    mechanicId: null,
    mechanicName: null,
    toJSON() {
      return { ...this };
    },
    ...overrides,
  };
  requests.push(request);
  return request;
};

const addUser = (values = {}) => {
  const user = {
    id: 'mechanic-1',
    role: 'MECHANIC',
    verificationStatus: 'APPROVED',
    isActive: true,
    isAvailable: true,
    fullName: 'Test Mechanic',
    phone: '+923001234567',
    password: 'unchanged',
    saveCalls: 0,
    async save() {
      this.saveCalls += 1;
    },
    toJSON() {
      return { ...this };
    },
    ...values,
  };
  users.push(user);
  return user;
};

test('request details are restricted to participants', async () => {
  addRequest();
  addUser({ id: 'driver-2', role: 'DRIVER' });
  const outsiderToken = tokenFor('driver-2', 'DRIVER');

  const response = await requestAs('GET', '/requests/request-1', outsiderToken);

  assert.equal(response.status, 404);
});

test('assigned mechanic location updates persist and broadcast to the request and driver rooms', async () => {
  const request = addRequest({
    status: 'ACCEPTED',
    mechanicId: 'mechanic-1',
  });
  addUser();

  const response = await requestAs(
    'PATCH',
    '/requests/request-1/location',
    tokenFor('mechanic-1', 'MECHANIC'),
    { latitude: 31.5204, longitude: 74.3587 },
  );

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.request.mechanicLocation.latitude, 31.5204);
  assert.deepEqual(response.body.request.mechanicLocation.longitude, 74.3587);
  assert.ok(response.body.request.mechanicLocation.updatedAt);
  assert.deepEqual(
    socketEvents.map(({ room, event }) => ({ room, event })),
    [
      { room: 'request_request-1', event: 'mechanic:location' },
      { room: 'user_driver-1', event: 'mechanic:location' },
    ],
  );
  assert.equal(socketEvents[0].payload.mechanicId, 'mechanic-1');
  assert.equal(request.mechanicLocation.latitude, 31.5204);
});

test('mechanic location updates reject invalid coordinates, non-assignees, and inactive requests', async () => {
  addRequest({ status: 'ACCEPTED', mechanicId: 'mechanic-1' });
  addRequest({
    id: 'request-2',
    status: 'COMPLETED',
    mechanicId: 'mechanic-1',
  });
  addUser();
  addUser({ id: 'driver-1', role: 'DRIVER' });

  const invalidCoordinates = await requestAs(
    'PATCH',
    '/requests/request-1/location',
    tokenFor('mechanic-1', 'MECHANIC'),
    { latitude: 91, longitude: 74 },
  );
  const completedRequest = await requestAs(
    'PATCH',
    '/requests/request-2/location',
    tokenFor('mechanic-1', 'MECHANIC'),
    { latitude: 31, longitude: 74 },
  );
  const nonMechanic = await requestAs(
    'PATCH',
    '/requests/request-1/location',
    tokenFor('driver-1', 'DRIVER'),
    { latitude: 31, longitude: 74 },
  );

  assert.equal(invalidCoordinates.status, 400);
  assert.equal(completedRequest.status, 409);
  assert.equal(nonMechanic.status, 403);
  assert.equal(socketEvents.length, 0);
});

test('protected routes reject missing, malformed, expired, and demo tokens', async () => {
  const missing = await fetch(`${baseUrl}/requests/request-1`);
  const malformed = await requestAs('GET', '/requests/request-1', 'demo-not-a-jwt');
  const expiredToken = jwt.sign(
    { id: 'driver-1', role: 'DRIVER' },
    process.env.JWT_SECRET,
    { expiresIn: -1 },
  );
  const expired = await requestAs('GET', '/requests/request-1', expiredToken);

  assert.equal(missing.status, 401);
  assert.equal(malformed.status, 401);
  assert.equal(expired.status, 401);
});

test('malformed resource IDs are rejected before database access', async () => {
  addUser({ id: 'driver-1', role: 'DRIVER' });
  const response = await requestAs(
    'GET',
    '/requests/invalid.id',
    tokenFor('driver-1', 'DRIVER'),
  );
  assert.equal(response.status, 400);
});

test('mechanic verification documents require files and remain admin-only', async () => {
  const mechanic = addUser({ id: 'mechanic-docs-1' });
  const missingFiles = await requestAs(
    'POST',
    '/auth/upload-docs',
    tokenFor(mechanic.id, 'MECHANIC'),
  );
  assert.equal(missingFiles.status, 400);
  assert.equal(mechanic.documents, undefined);

  const form = new FormData();
  const appendPng = (field, filename) => form.append(
    field,
    new Blob([Buffer.from('89504e470d0a1a0a', 'hex')], { type: 'image/png' }),
    filename,
  );
  appendPng('cnicFront', 'front.png');
  appendPng('cnicBack', 'back.png');
  appendPng('license', 'licence.png');
  appendPng('utilityBill', 'bill.png');
  for (let index = 0; index < 5; index += 1) {
    appendPng('workshopPics', `workshop-${index + 1}.png`);
  }
  form.append(
    'policeCert',
    new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    'certificate.pdf',
  );

  const uploadResponse = await fetch(`${baseUrl}/auth/upload-docs`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenFor(mechanic.id, 'MECHANIC')}` },
    body: form,
  });
  const uploadBody = await uploadResponse.json();
  assert.equal(uploadResponse.status, 200);
  assert.equal(uploadBody.documents.workshopPics.length, 5);
  assert.equal(mechanic.verificationStatus, 'PENDING');
  uploadedFilenames.push(
    uploadBody.documents.cnicFront,
    uploadBody.documents.cnicBack,
    uploadBody.documents.license,
    uploadBody.documents.utilityBill,
    ...uploadBody.documents.workshopPics,
    uploadBody.documents.policeCert,
  );

  const admin = addUser({ id: 'admin-docs-1', role: 'ADMIN' });
  const adminToken = tokenFor(admin.id, admin.role);
  const documentResponse = await fetch(
    `${baseUrl}/admin/users/${mechanic.id}/documents/cnicFront`,
    { headers: { Authorization: `Bearer ${adminToken}` } },
  );
  assert.equal(documentResponse.status, 200);
  assert.equal(Buffer.from(await documentResponse.arrayBuffer()).toString('hex'), '89504e470d0a1a0a');

  const driver = addUser({ id: 'driver-docs-1', role: 'DRIVER' });
  const deniedResponse = await fetch(
    `${baseUrl}/admin/users/${mechanic.id}/documents/cnicFront`,
    { headers: { Authorization: `Bearer ${tokenFor(driver.id, driver.role)}` } },
  );
  assert.equal(deniedResponse.status, 403);
});

test('inactive database accounts cannot continue using existing JWTs', async () => {
  addUser({ id: 'driver-1', role: 'DRIVER', isActive: false });
  const response = await requestAs(
    'GET',
    '/requests/driver',
    tokenFor('driver-1', 'DRIVER'),
  );
  assert.equal(response.status, 401);
});

test('central error middleware returns safe JSON for malformed request bodies', async () => {
  const errorApp = express();
  errorApp.use(express.json());
  errorApp.post('/', (_req, res) => res.json({ ok: true }));
  errorApp.use(errorHandler);
  const errorServer = await new Promise((resolve) => {
    const listener = errorApp.listen(0, '127.0.0.1', () => resolve(listener));
  });

  try {
    const response = await fetch(`http://127.0.0.1:${errorServer.address().port}/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid',
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.deepEqual(body, {
      message: 'Request body is malformed.',
      code: 'INVALID_REQUEST',
    });
  } finally {
    await new Promise((resolve, reject) => {
      errorServer.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test('database role, not the JWT role, controls admin access', async () => {
  addUser({ id: 'driver-1', role: 'DRIVER' });
  const response = await requestAs(
    'GET',
    '/admin/users',
    tokenFor('driver-1', 'ADMIN'),
  );
  assert.equal(response.status, 403);
});

test('database role and active status changes apply immediately to an old JWT', async () => {
  const caller = addUser({ id: 'operator-1', role: 'DRIVER' });
  const target = addUser({ id: 'target-mechanic', role: 'MECHANIC' });
  const existingToken = tokenFor('operator-1', 'DRIVER');

  const deniedBeforePromotion = await requestAs(
    'PATCH',
    '/admin/users/target-mechanic/verify',
    existingToken,
    { verificationStatus: 'APPROVED' },
  );
  assert.equal(deniedBeforePromotion.status, 403);

  caller.role = 'ADMIN';
  const allowedAfterPromotion = await requestAs(
    'PATCH',
    '/admin/users/target-mechanic/verify',
    existingToken,
    { verificationStatus: 'APPROVED' },
  );
  assert.equal(allowedAfterPromotion.status, 200);
  assert.equal(target.verificationStatus, 'APPROVED');

  caller.isActive = false;
  const deniedAfterDeactivation = await requestAs(
    'PATCH',
    '/admin/users/target-mechanic/verify',
    existingToken,
    { verificationStatus: 'REJECTED' },
  );
  assert.equal(deniedAfterDeactivation.status, 401);
});

test('database-backed admin retains access to admin operations', async () => {
  addUser({ id: 'admin-1', role: 'ADMIN' });
  const target = addUser({ id: 'target-mechanic', role: 'MECHANIC' });
  const response = await requestAs(
    'PATCH',
    '/admin/users/target-mechanic/verify',
    tokenFor('admin-1', 'DRIVER'),
    { verificationStatus: 'APPROVED' },
  );
  assert.equal(response.status, 200);
  assert.equal(target.verificationStatus, 'APPROVED');
});

test('admin pagination values are validated before querying users', async () => {
  addUser({ id: 'admin-1', role: 'ADMIN' });
  const response = await requestAs(
    'GET',
    '/admin/users?page=0&limit=101',
    tokenFor('admin-1', 'ADMIN'),
  );
  assert.equal(response.status, 400);
});

test('pending mechanics cannot accept requests', async () => {
  const request = addRequest();
  addUser({ verificationStatus: 'PENDING' });
  const response = await requestAs(
    'PATCH',
    '/requests/request-1/status',
    tokenFor('mechanic-1', 'MECHANIC'),
    { status: 'ACCEPTED' },
  );
  assert.equal(response.status, 403);
  assert.equal(request.status, 'PENDING');
});

test('offline mechanics cannot accept requests', async () => {
  const request = addRequest();
  addUser({ isAvailable: false });
  const response = await requestAs(
    'PATCH',
    '/requests/request-1/status',
    tokenFor('mechanic-1', 'MECHANIC'),
    { status: 'ACCEPTED' },
  );
  assert.equal(response.status, 409);
  assert.equal(request.status, 'PENDING');
});

test('acceptance uses an atomic unassigned-pending filter', async () => {
  const request = addRequest();
  addUser();
  const response = await requestAs(
    'PATCH',
    '/requests/request-1/status',
    tokenFor('mechanic-1', 'MECHANIC'),
    { status: 'ACCEPTED' },
  );

  assert.equal(response.status, 200);
  assert.deepEqual(lastRequestUpdateFilter, {
    id: 'request-1',
    status: 'PENDING',
    mechanicId: null,
    declinedBy: { $ne:'mechanic-1' },
  });
  assert.equal(request.mechanicId, 'mechanic-1');
  assert.equal(request.status, 'ACCEPTED');
});

test('request creation rejects malformed fields', async () => {
  const driverToken = tokenFor('driver-1', 'DRIVER');
  addUser({ id: 'driver-1', role: 'DRIVER' });
  const response = await requestAs('POST', '/requests', driverToken, {
    serviceType: { $ne: '' },
    location: [],
  });
  assert.equal(response.status, 400);
});

test('unsupported request status is rejected', async () => {
  addUser({ id: 'driver-1', role: 'DRIVER' });
  const response = await requestAs(
    'PATCH',
    '/requests/request-1/status',
    tokenFor('driver-1', 'DRIVER'),
    { status: 'REFUNDED' },
  );
  assert.equal(response.status, 400);
});

test('invalid request lifecycle transition is rejected atomically', async () => {
  addRequest({ status: 'ACCEPTED', mechanicId: 'mechanic-1' });
  addUser({ id: 'mechanic-1', role: 'MECHANIC' });
  const response = await requestAs(
    'PATCH',
    '/requests/request-1/status',
    tokenFor('mechanic-1', 'MECHANIC'),
    { status: 'COMPLETED', cost: 100 },
  );
  assert.equal(response.status, 409);
});

test('only the assigned mechanic can send chat messages', async () => {
  addRequest({ status: 'ACCEPTED', mechanicId: 'mechanic-1' });
  addUser({ id: 'mechanic-2', role: 'MECHANIC' });
  const outsiderToken = tokenFor('mechanic-2', 'MECHANIC');
  const response = await requestAs('POST', '/chat', outsiderToken, {
    requestId: 'request-1',
    text: 'Hello',
  });
  assert.equal(response.status, 404);
  assert.equal(messages.length, 0);
});

test('only the assigned mechanic can read chat history', async () => {
  addRequest({ status: 'ACCEPTED', mechanicId: 'mechanic-1' });
  addUser({ id: 'mechanic-2', role: 'MECHANIC' });
  const response = await requestAs(
    'GET',
    '/chat/request-1',
    tokenFor('mechanic-2', 'MECHANIC'),
  );
  assert.equal(response.status, 404);
});

test('feedback rejects a mechanic not assigned to the completed request', async () => {
  addRequest({ status: 'COMPLETED', mechanicId: 'mechanic-1' });
  const driverToken = tokenFor('driver-1', 'DRIVER');
  addUser({ id: 'driver-1', role: 'DRIVER' });
  const response = await requestAs('POST', '/feedback', driverToken, {
    requestId: 'request-1',
    mechanicId: 'mechanic-2',
    rating: 5,
  });
  assert.equal(response.status, 400);
  assert.equal(feedbacks.length, 0);
});

test('completed request feedback is accepted from its driver', async () => {
  addRequest({ status: 'COMPLETED', mechanicId: 'mechanic-1' });
  addUser({ id: 'driver-1', role: 'DRIVER' });
  const response = await requestAs('POST', '/feedback', tokenFor('driver-1', 'DRIVER'), {
    requestId: 'request-1',
    mechanicId: 'mechanic-1',
    rating: 5,
    comment: 'Good service',
  });
  assert.equal(response.status, 201);
  assert.equal(feedbacks.length, 1);
  assert.equal(feedbacks[0].driverId, 'driver-1');
});

test('driver-to-mechanic request lifecycle completes and accepts driver feedback', async () => {
  addUser({ id: 'driver-1', role: 'DRIVER', fullName: 'Test Driver' });
  addUser({ id: 'mechanic-1', role: 'MECHANIC', fullName: 'Test Mechanic' });

  const created = await requestAs('POST', '/requests', tokenFor('driver-1', 'DRIVER'), {
    serviceType: 'Tire repair',
    location: { latitude: 31.52, longitude: 74.35 },
    notes: 'Flat tire',
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.request.status, 'PENDING');
  assert.equal(requests.length, 1);
  const requestId = created.body.request.id;

  const available = await requestAs(
    'GET',
    '/requests/pending',
    tokenFor('mechanic-1', 'MECHANIC'),
  );
  assert.equal(available.status, 200);
  assert.equal(available.body.requests[0].id, requestId);

  const accepted = await requestAs(
    'PATCH',
    `/requests/${requestId}/status`,
    tokenFor('mechanic-1', 'MECHANIC'),
    { status: 'ACCEPTED' },
  );
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.request.status, 'ACCEPTED');
  assert.equal(accepted.body.request.mechanicId, 'mechanic-1');

  const inProgress = await requestAs(
    'PATCH',
    `/requests/${requestId}/status`,
    tokenFor('mechanic-1', 'MECHANIC'),
    { status: 'IN_PROGRESS' },
  );
  assert.equal(inProgress.status, 200);
  assert.equal(inProgress.body.request.status, 'IN_PROGRESS');

  const completed = await requestAs(
    'PATCH',
    `/requests/${requestId}/status`,
    tokenFor('mechanic-1', 'MECHANIC'),
    { status: 'COMPLETED', cost: 2500 },
  );
  assert.equal(completed.status, 200);
  assert.equal(completed.body.request.status, 'COMPLETED');
  assert.equal(completed.body.request.cost, '2500');
  assert.equal(completed.body.request.securityFee, 250);
  assert.equal(completed.body.request.totalAmount, 2750);
  assert.equal(completed.body.request.paymentStatus, 'UNPAID');

  const driverView = await requestAs(
    'GET',
    `/requests/${requestId}`,
    tokenFor('driver-1', 'DRIVER'),
  );
  assert.equal(driverView.status, 200);
  assert.equal(driverView.body.request.status, 'COMPLETED');
  assert.equal(driverView.body.request.totalAmount, 2750);

  const paymentConfirmation = await requestAs(
    'PATCH',
    `/requests/${requestId}/confirm-payment`,
    tokenFor('driver-1', 'DRIVER'),
  );
  assert.equal(paymentConfirmation.status, 200);
  assert.equal(paymentConfirmation.body.success, true);
  assert.equal(paymentConfirmation.body.request.paymentStatus, 'UNPAID');
  assert.ok(paymentConfirmation.body.request.driverPaidAt);

  const feedback = await requestAs('POST', '/feedback', tokenFor('driver-1', 'DRIVER'), {
    requestId,
    mechanicId: 'mechanic-1',
    rating: 5,
    comment: 'Good service',
  });
  assert.equal(feedback.status, 201);
  assert.equal(feedbacks.length, 1);
  assert.equal(requests[0].status, 'COMPLETED');
});

test('only the requesting driver can confirm payment for a completed request', async () => {
  addUser({ id: 'driver-1', role: 'DRIVER' });
  addUser({ id: 'other-driver', role: 'DRIVER' });
  addRequest({
    driverId: 'driver-1',
    status: 'COMPLETED',
    cost: '1000',
    securityFee: 100,
    totalAmount: 1100,
    paymentStatus: 'UNPAID',
  });

  const response = await requestAs(
    'PATCH',
    '/requests/request-1/confirm-payment',
    tokenFor('other-driver', 'DRIVER'),
  );
  assert.equal(response.status, 404);
  assert.equal(requests[0].paymentStatus, 'UNPAID');
});

test('POST confirm-payment records the driver report pending a mechanic receipt', async () => {
  addUser({ id: 'driver-1', role: 'DRIVER' });
  addRequest({ driverId: 'driver-1', status: 'COMPLETED', paymentStatus: 'UNPAID' });

  const response = await requestAs(
    'POST',
    '/requests/request-1/confirm-payment',
    tokenFor('driver-1', 'DRIVER'),
  );

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.request.paymentStatus, 'UNPAID');
  assert.ok(response.body.request.driverPaidAt);
});

test('payment confirmation rejects requests that are not completed', async () => {
  addUser({ id: 'driver-1', role: 'DRIVER' });
  addRequest({ driverId: 'driver-1', status: 'IN_PROGRESS', paymentStatus: 'UNPAID' });

  const response = await requestAs(
    'PATCH',
    '/requests/request-1/confirm-payment',
    tokenFor('driver-1', 'DRIVER'),
  );

  assert.equal(response.status, 409);
  assert.equal(requests[0].paymentStatus, 'UNPAID');
});

test('payment confirmation is idempotent for a request already marked paid', async () => {
  addUser({ id: 'driver-1', role: 'DRIVER' });
  addRequest({ driverId: 'driver-1', status: 'COMPLETED', paymentStatus: 'PAID' });

  const response = await requestAs(
    'PATCH',
    '/requests/request-1/confirm-payment',
    tokenFor('driver-1', 'DRIVER'),
  );
  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.request.paymentStatus, 'PAID');
});

test('profile updates cannot change the phone without phone verification', async () => {
  const user = addUser({ id: 'driver-1', role: 'DRIVER' });
  const response = await requestAs(
    'PATCH',
    '/profile',
    tokenFor('driver-1', 'DRIVER'),
    { phone: '+923009999999' },
  );

  assert.equal(response.status, 409);
  assert.equal(user.phone, '+923001234567');
  assert.equal(user.saveCalls, 0);
});

test('admin account status rejects string booleans', async () => {
  addUser({ id: 'target-user', role: 'DRIVER' });
  addUser({ id: 'admin-1', role: 'ADMIN' });

  const response = await requestAs(
    'PATCH',
    '/admin/users/target-user/status',
    tokenFor('admin-1', 'ADMIN'),
    { isActive: 'false' },
  );
  assert.equal(response.status, 400);
});

test('admin account status response omits the password hash', async () => {
  addUser({ id: 'target-user', role: 'DRIVER' });
  addUser({ id: 'admin-1', role: 'ADMIN' });
  const response = await requestAs(
    'PATCH',
    '/admin/users/target-user/status',
    tokenFor('admin-1', 'ADMIN'),
    { isActive: false },
  );
  assert.equal(response.status, 200);
  assert.equal(Object.hasOwn(response.body.user, 'password'), false);
});

test('document upload requires the complete mechanic document set', async () => {
  addUser({ id: 'mechanic-1', role: 'MECHANIC' });
  const mechanicToken = tokenFor('mechanic-1', 'MECHANIC');
  const response = await requestAs(
    'POST',
    '/auth/upload-docs',
    mechanicToken,
    { documents: ['license.jpg'] },
  );
  assert.equal(response.status, 400);
  assert.match(response.body.message, /CNIC front and back, a driving licence, a utility bill, five workshop photos/);
});

test('wallet top-up remains unavailable without a payment provider', async () => {
  addUser({ id: 'driver-1', role: 'DRIVER' });
  const response = await requestAs(
    'POST',
    '/payments/wallet/topup',
    tokenFor('driver-1', 'DRIVER'),
    { amount: 1000 },
  );
  assert.equal(response.status, 501);
});
