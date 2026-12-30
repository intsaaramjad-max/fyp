const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { test, before, after } = require('node:test');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { createRequire } = require('node:module');
const { io } = createRequire(require.resolve('../../frontend/package.json'))('socket.io-client');

const dbName = 'roadrescue_test_' + randomUUID().replaceAll('-', '');
process.env.JWT_SECRET = randomUUID();
process.env.BANK_DETAILS_KEY = require('node:crypto').randomBytes(32).toString('hex');
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/' + dbName;
process.env.AI_SERVICE_URL = 'http://127.0.0.1:' + Number(process.env.TEST_AI_PORT);
process.env.AI_SERVICE_API_KEY = process.env.TEST_AI_KEY || '';
const fs = require('node:fs');
const path = require('node:path');
const uploadDir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'rr-upload-'));
process.env.TEST_UPLOAD_DIR = uploadDir;
process.env.SAFEPAY_SANDBOX_SECRET_KEY = '';
process.env.SAFEPAY_SANDBOX_MERCHANT_KEY = '';
const app = require('../server');
const User = require('../models/User');
const { attachSocketServer } = require('../realtime/socketServer');

const sockets = [];
const tokens = {};
let origin;
let realtime;

async function api(role, method, path, body, expected = 200) {
  const res = await fetch(origin + '/api' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(tokens[role] ? { Authorization: 'Bearer ' + tokens[role] } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json();
  assert.equal(res.status, expected, method + ' ' + path + ' ' + (data.message || res.status));
  return data;
}

async function connect(role) {
  const socket = io(origin, { auth: { token: tokens[role] }, transports: ['websocket'], reconnection: false });
  sockets.push(socket);
  await event(socket, 'connect');
  return socket;
}

function event(socket, name) {
  return once(socket, name, { signal: AbortSignal.timeout(5000) }).then(([data]) => data);
}

before(async () => {
  // Use only a new local database. Never load the application database URI.
  await mongoose.connect('mongodb://127.0.0.1:27017/' + dbName, { serverSelectionTimeoutMS: 4000 });
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  realtime = attachSocketServer(app.httpServer, new Set());
  app.set('io', realtime);
  app.httpServer.listen(0, '127.0.0.1');
  await once(app.httpServer, 'listening');
  origin = 'http://127.0.0.1:' + app.httpServer.address().port;
  process.env.EXPO_PUBLIC_API_URL = origin + '/api';
  const password = randomUUID();
  for (const role of ['DRIVER', 'MECHANIC', 'ADMIN']) {
    const email = role.toLowerCase() + '@example.invalid';
    await User.create({
      id: role, fullName: 'Test ' + role, role, email,
      phone: '+92300123456' + Object.keys(tokens).length, password: await bcrypt.hash(password, 4),
    });
    const result = await api(null, 'POST', '/auth/login', { email, password });
    assert.equal(result.user.role, role);
    assert.equal(result.user.password, undefined);
    tokens[role] = result.token;
  }
});

after(async () => {
  sockets.forEach(socket => socket.disconnect());
  if (realtime) await realtime.close();
  try {
    if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName) {
      await mongoose.connection.dropDatabase();
    }
  } finally {
    await mongoose.disconnect();
    for (const filename of fs.readdirSync(uploadDir)) fs.unlinkSync(path.join(uploadDir, filename));
    fs.rmdirSync(uploadDir);
  }
});

test('bank details are encrypted, masked, owner-only and removable', async () => {
  const path = '/profile/bank';
  const body = {holder:'Test Person',bankName:'Demo',iban:'PK36SCBL0000001123456702'};
  await api('DRIVER','PATCH',path,body,403);
  await api('MECHANIC','PATCH',path,{...body,iban:'PK00SCBL0000001123456702'},400);
  const saved = await api('MECHANIC','PATCH',path,body);
  assert.equal(saved.bank.lastFour,'6702');
  const stored = await User.findOne({id:'MECHANIC'}).select('+bankDetails');
  assert.ok(stored.bankDetails && !stored.bankDetails.includes(body.iban));
  assert.equal(stored.toJSON().bankDetails,undefined);
  assert.equal((await api('MECHANIC','GET',path)).bank.iban,undefined);
  await api('MECHANIC','DELETE',path);
  assert.equal((await api('MECHANIC','GET',path)).bank,null);
});

test('contacts persist privately and reject duplicates and cross-account removal', async () => {
  const path = '/profile/contacts';
  const contact = { name: 'Test Friend', relation: 'Friend', phone: '0300 0000878' };
  await api('DRIVER', 'POST', path, { ...contact, phone: '123' }, 400);
  const saved = (await api('DRIVER', 'POST', path, contact, 201)).contact;
  assert.equal(saved.phone, '+923000000878');
  await api('DRIVER', 'POST', path, { ...contact, phone: saved.phone }, 409);
  assert.deepEqual((await api('MECHANIC', 'GET', path)).contacts, []);
  await api('MECHANIC', 'DELETE', path + '/' + saved.id, undefined, 404);
  assert.deepEqual((await api('DRIVER', 'GET', path)).contacts, [saved]);
  assert.equal((await api('DRIVER', 'GET', '/auth/me')).user.emergencyContacts, undefined);
  const { users } = await api('ADMIN', 'GET', '/admin/users');
  assert.ok(users.every(u => !u.emergencyContacts));
  await api('DRIVER', 'DELETE', path + '/' + saved.id);
  assert.deepEqual((await api('DRIVER', 'GET', path)).contacts, []);
});

test('profile and saved vehicle lifecycle', async () => {
  await api('DRIVER', 'PATCH', '/profile', { fullName: 'Updated Driver' });
  assert.equal((await api('DRIVER', 'GET', '/profile')).user.fullName, 'Updated Driver');
  const path = '/profile/vehicles';
  const vehicle = { make: 'Test', model: 'Sedan', plateNumber: 'ABC-123', year: '2020', fuel: 'Hybrid', transmission: 'Automatic' };
  const { vehicle: saved } = await api('DRIVER', 'POST', path, vehicle, 201);
  assert.equal(saved.isPrimary, true);
  assert.equal(saved.fuel, 'Hybrid');
  assert.equal(saved.transmission, 'Automatic');
  await api('DRIVER', 'PATCH', path + '/' + saved.id, { fuel: 'Not fuel' }, 400);
  await api('DRIVER', 'PATCH', path + '/' + saved.id, { color: 'Blue' });
  assert.equal((await api('DRIVER', 'GET', path)).vehicles[0].color, 'Blue');
  await api('DRIVER', 'DELETE', path + '/' + saved.id);
  assert.equal((await api('DRIVER', 'GET', path)).vehicles.length, 0);
});

const png = fs.readFileSync(path.join(__dirname, '../../frontend/assets/images/icon.png'));
function addImage(form, field) {
  form.append(field, new Blob([png], { type: 'image/png' }), field + '.png');
}
async function upload(role, endpoint, body, expected = 200) {
  const response = await fetch(origin + '/api' + endpoint, {
    method: 'POST', headers: { Authorization: 'Bearer ' + tokens[role] }, body,
    signal: AbortSignal.timeout(30000),
  });
  const data = await response.json();
  assert.equal(response.status, expected, endpoint + ' ' + (data.message || response.status));
  return data;
}

test('mechanic documents require all ten files and admin-only download', async () => {
  const form = new FormData();
  addImage(form, 'cnicFront');
  await upload('MECHANIC', '/auth/upload-docs', form, 400);
  assert.deepEqual(fs.readdirSync(uploadDir), []);
  for (const field of ['cnicBack', 'policeCert', 'license', 'utilityBill', ...Array(5).fill('workshopPics')]) addImage(form, field);
  const { user } = await upload('MECHANIC', '/auth/upload-docs', form);
  assert.equal(user.documents.workshopPics.length, 5);
  const url = origin + '/api/admin/users/MECHANIC/documents/cnicFront';
  const get = role => fetch(url, { headers: { Authorization: 'Bearer ' + tokens[role] } });
  assert.equal((await get('DRIVER')).status, 403);
  const downloaded = await get('ADMIN');
  assert.equal(downloaded.status, 200);
  assert.ok(png.equals(Buffer.from(await downloaded.arrayBuffer())));
});

test('non-face images cannot verify either role', async () => {
  const form = new FormData();
  for (const field of ['front', 'left', 'right']) addImage(form, field);
  assert.equal((await upload('MECHANIC', '/ai/verify-mechanic-biometric', form)).isMatch, false);
  assert.equal((await upload('DRIVER', '/ai/verify-face', form)).verified, false);
});

test('admin approval, matching, chat, calls, GPS, cash, feedback and reporting', async () => {
  const driver = await connect('DRIVER');
  const mechanic = await connect('MECHANIC');
  await api('MECHANIC', 'GET', '/requests/pending', undefined, 403);
  await api('ADMIN', 'PATCH', '/admin/users/MECHANIC/verify', { verificationStatus: 'APPROVED' }, 400);
  // This synthetic account has no real face. Seed a reviewed positive result for the assignment scenario.
  await User.updateOne({ id: 'MECHANIC' }, { faceVerified:true, biometricMatchStatus:'MATCH' });
  await api('ADMIN', 'PATCH', '/admin/users/MECHANIC/verify', { verificationStatus: 'APPROVED' });
  await api('MECHANIC', 'PATCH', '/profile/availability', { isAvailable: true });
  const location = { latitude: 31.52, longitude: 74.35, address: 'Test pickup' };
  const { request } = await api('DRIVER', 'POST', '/requests', { serviceType: 'Battery', location }, 201);
  const requestId = request.id;
  const path = '/requests/' + requestId;
  const matches = await api('MECHANIC', 'GET', '/requests/pending?lat=31.52&lng=74.35&radiusKm=1');
  assert.equal(matches.requests[0].distanceKm, 0);
  const preview = await api('MECHANIC', 'GET', path);
  assert.equal(preview.request.status, 'PENDING');
  assert.equal(preview.request.driverPhone, undefined);
  await api('MECHANIC', 'PATCH', '/profile', {
    servicesOffered: [{ id: 'battery', title: 'Battery Assistance', enabled: false }],
  });
  assert.equal((await api('MECHANIC', 'GET', '/requests/pending')).requests.length, 0);
  await api('MECHANIC', 'PATCH', '/profile', {
    servicesOffered: [{ id: 'battery', title: 'Battery Assistance', enabled: true }],
  });
  const status = (value, expected = 200) => api('MECHANIC', 'PATCH', path + '/status', value, expected);
  await status({ status: 'ACCEPTED' });
  await status({ status: 'ACCEPTED' }, 409);
  const message = event(mechanic, 'chat:message');
  await api('DRIVER', 'POST', '/chat', { requestId, text: 'At the gate' }, 201);
  assert.equal((await message).chatMessage.text, 'At the gate');
  const readPath = '/chat/' + requestId + '/read';
  await api('MECHANIC', 'PATCH', readPath, { messageIds:['unseen'] });
  assert.equal((await api('DRIVER', 'GET', '/chat/' + requestId)).messages[0].isRead, false);
  const receipt = event(driver, 'chat:read');
  await api('MECHANIC', 'PATCH', readPath, { messageIds:[(await message).chatMessage.id] });
  assert.equal((await receipt).requestId, requestId);
  assert.equal((await api('DRIVER', 'GET', '/chat/' + requestId)).messages[0].isRead, true);
  const incoming = event(mechanic, 'call:incoming');
  driver.emit('call:initiate', { requestId, targetUserId: 'MECHANIC' });
  assert.equal((await incoming).callerId, 'DRIVER');
  const accepted = event(driver, 'call:accepted');
  mechanic.emit('call:accept', { requestId });
  await accepted;
  const chunk = event(mechanic, 'call:audio-chunk');
  driver.emit('call:audio-chunk', { requestId, base64: 'dGVzdA==', extension: 'webm' });
  assert.equal((await chunk).base64, 'dGVzdA==');
  const ended = event(driver, 'call:ended');
  mechanic.emit('call:end', { requestId });
  await ended;
  const gps = event(driver, 'mechanic:location');
  await api('MECHANIC', 'PATCH', path + '/location', location);
  assert.equal((await gps).mechanicLocation.latitude, location.latitude);
  await status({ status: 'IN_PROGRESS' });
  await status({ status: 'COMPLETED', cost: 850, distanceCharge:150, repairSummary:'Battery installed' });
  const reportCash = await api('DRIVER', 'PATCH', path + '/confirm-payment');
  assert.equal(reportCash.request.paymentStatus,'UNPAID');
  assert.equal(reportCash.request.repairCharge,850);
  assert.equal(reportCash.request.distanceCharge,150);
  await api('DRIVER','PATCH',path + '/receipt',{},403);
  const paid = await api('MECHANIC','PATCH',path + '/receipt');
  assert.ok(paid.request.receivedAt);
  await api('MECHANIC','PATCH',path + '/receipt',{},409);
  assert.equal(paid.request.totalAmount, 1100);
  assert.equal(paid.request.paymentStatus, 'PAID');
  const review = { requestId, mechanicId: 'MECHANIC', rating: 5 };
  await api('DRIVER', 'POST', '/feedback', review, 201);
  await api('DRIVER', 'POST', '/feedback', review, 400);
  const earnings = await api('MECHANIC', 'GET', '/earnings/MECHANIC');
  assert.equal(earnings.summary.totalEarnings, '1000.00');
  assert.equal((await api('ADMIN', 'GET', '/admin/stats')).stats.totalRequests, 1);
  assert.equal((await api('DRIVER', 'GET', '/payments/transactions')).transactions[0].amount, 1100);
  const report = await api('ADMIN', 'GET', '/admin/payments');
  assert.equal(report.summary.mechanicEarnings, '1000.00');
});

test('nearby matching, local decline, one-shot auto-accept, arrival and trust', async () => {
  const location={latitude:31.5201,longitude:74.35};
  const dispatch = autoAccept => api('MECHANIC','PATCH','/requests/dispatch',{...location,radiusKm:10,autoAccept});
  const create = async () => (await api('DRIVER','POST','/requests',{location,serviceType:'Battery'},201)).request;
  await dispatch(true);
  assert.equal((await api('MECHANIC','PATCH','/requests/dispatch',{autoAccept:false})).autoAccept,false);
  await dispatch(false);
  const offer=await create();
  const path='/requests/'+offer.id;
  await api('MECHANIC','PATCH',path+'/decline');
  assert.ok(!(await api('MECHANIC','GET','/requests/pending')).requests.some(j=>j.id===offer.id));
  await api('MECHANIC','PATCH',path+'/status',{status:'ACCEPTED'},409);
  await api('DRIVER','PATCH',path+'/status',{status:'CANCELLED'});
  await dispatch(true);
  const active=await create();
  assert.equal(active.mechanicId,'MECHANIC');
  assert.equal(active.status,'ACCEPTED');
  assert.ok((await api('MECHANIC','PATCH','/requests/'+active.id+'/arrival')).request.arrivedAt);
  assert.equal((await api('MECHANIC','GET','/auth/me')).user.autoAccept,false);
  const {stats}=await api('DRIVER','GET','/feedback/mechanic/MECHANIC');
  assert.equal(stats.trustScore,81);
  await api('DRIVER','PATCH','/requests/'+active.id+'/status',{status:'CANCELLED'});
});

test('support and notifications', async () => {
  const { ticket } = await api('DRIVER', 'POST', '/support', { message: 'Test support', subject: 'Trip' }, 201);
  assert.equal(ticket.subject, 'Trip');
  await api('ADMIN', 'PATCH', '/support/' + ticket.id + '/status', { status: 'RESOLVED' });
  assert.equal((await api('DRIVER', 'GET', '/support/my')).tickets[0].status, 'RESOLVED');
  await api('ADMIN', 'POST', '/admin/notifications', { userId: 'DRIVER', title: 'Test', body: 'Hello', type: 'info' }, 201);
  assert.ok((await api('DRIVER', 'GET', '/notifications')).unreadCount > 0);
  await api('DRIVER', 'PATCH', '/notifications/read-all');
  assert.equal((await api('DRIVER', 'GET', '/notifications')).unreadCount, 0);
});

test('authenticated backend to FastAPI diagnosis and invalid input', async () => {
  const result = await api('DRIVER', 'POST', '/ai/diagnose', { symptoms: 'flat tyre' });
  assert.equal(result.diagnosis.recommendedService, 'Flat Tire');
  assert.equal(result.diagnosis.modelEngine, 'Symptom keywords');
  await api('DRIVER', 'POST', '/ai/diagnose', { symptoms: 'unknown issue' }, 400);
});

test('address-only pickup, invalid coordinates, cancellation and admin access', async () => {
  const serviceType = 'Tow Truck';
  await api('DRIVER', 'GET', '/admin/stats', undefined, 403);
  await api('DRIVER', 'POST', '/requests', { serviceType, location: { latitude: 100, longitude: 5 } }, 400);
  const location = { address: 'Gate 3' };
  const { request } = await api('DRIVER', 'POST', '/requests', { serviceType, location }, 201);
  assert.deepEqual(request.location, location);
  const path = '/requests/' + request.id;
  await api('DRIVER', 'PATCH', path + '/status', { status: 'CANCELLED' });
  await api('MECHANIC', 'PATCH', path + '/status', { status: 'ACCEPTED' }, 409);
});

test('new frontend session, vehicle store and AI store use the running API', async () => {
  const { load } = require('../../frontend/test/load-client.cjs');
  const client = load('@/services/client');
  const session = load('@/services/session');
  assert.equal(client.base, origin + '/api');
  client.authorize(tokens.DRIVER);
  const { user } = await client.api('/auth/me');
  await session.establish({ user, token: tokens.DRIVER });
  assert.equal(session.landing(session.useSession.getState().user), '/home');
  const vehicles = load('@/store/vehiclesStore').useVehiclesStore;
  await vehicles.getState().add({ type:'car', make:'Test', model:'Sedan', plate:'ABC-123', year:'2020' });
  const saved = vehicles.getState().vehicles.find(item => item.id === vehicles.getState().activeId);
  assert.equal(saved.plate, 'ABC-123');
  const ai = load('@/store/aiStore').useAiStore;
  const text = await ai.getState().diagnose('describe', 'flat tyre', saved.plate);
  assert.equal(text.result.recommendedService, 'Flat Tire');
  const image = await ai.getState().diagnose('photo', 'data:image/png;base64,' + png.toString('base64'), saved.plate);
  assert.equal(image.result.modelEngine, 'TFLite-MobileNetV2');
  assert.equal(ai.getState().recent.length, 2);
  await client.api('/profile/vehicles/' + saved.id, 'DELETE');
  session.clear();
  assert.equal(ai.getState().recent.length, 0);
});

test('PNG travels through Express and TFLite, invalid file is rejected', async () => {
  const form = new FormData();
  form.set('mode', 'image');
  addImage(form, 'image');
  const result = await upload('DRIVER', '/ai/diagnose', form);
  assert.equal(result.diagnosis.modelEngine, 'TFLite-MobileNetV2');
  form.set('image', new Blob(['not png'], { type: 'image/png' }), 'test.png');
  await upload('DRIVER', '/ai/diagnose', form, 400);
});

test('WAV recording reaches the audio engine', async () => {
  const wav = Buffer.alloc(44 + 16000);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(16000, 40);
  for (let i = 0; i < 8000; i++) wav.writeInt16LE(Math.round(8200 * Math.sin(i * 0.3)), 44 + i * 2);
  const { load } = require('../../frontend/test/load-client.cjs');
  load('@/services/client').authorize(tokens.DRIVER);
  const ai = load('@/store/aiStore').useAiStore;
  const saved = await ai.getState().diagnose('sound', 'data:audio/wav;base64,' + wav.toString('base64'), 'Car');
  assert.equal(saved.result.modelEngine, 'Audio heuristic');
  load('@/services/session').clear();
});

test('Safepay SDK sandbox checkout and verification keep cash separate', async t => {
  const Request = require('../models/Request');
  const job = await Request.create({ driverId: 'DRIVER', location: { address: 'Test' }, serviceType: 'Battery',
    status: 'COMPLETED', totalAmount: 1100 });
  const endpoint = '/payments/sandbox/' + job.id;
  await api('DRIVER', 'POST', endpoint + '/checkout', {}, 503);
  await api('MECHANIC', 'POST', endpoint + '/checkout', {}, 403);
  const axios = createRequire(require.resolve('@sfpy/node-core'))('axios');
  const quote = { currency: 'PKR', amount: 110000 };
  const tracker = { token: 'track_test', state: 'TRACKER_PENDING', purchase_totals: { quote_amount: quote } };
  const calls = [];
  t.mock.method(axios.default, 'create', () => ({ request: async req => {
    calls.push(req);
    const data = req.url.endsWith('/passport/v1/token') ? 'test-only' : { tracker };
    return { status: 200, data: { data } };
  }}));
  process.env.SAFEPAY_SANDBOX_SECRET_KEY = 'fake-secret';
  process.env.SAFEPAY_SANDBOX_MERCHANT_KEY = 'fake-merchant';
  process.env.SAFEPAY_RETURN_URL = 'http://localhost:8081';
  assert.equal((await api('DRIVER', 'GET', '/payments/sandbox')).available, true);
  await api('DRIVER', 'POST', endpoint + '/verify', {}, 409);
  await Request.updateOne({ id: job.id }, { driverId: 'OTHER' });
  await api('DRIVER', 'POST', endpoint + '/checkout', {}, 404);
  assert.equal(calls.length, 0);
  await Request.updateOne({ id: job.id }, { driverId: 'DRIVER' });
  const { url } = await api('DRIVER', 'POST', endpoint + '/checkout', { amount: 1 });
  assert.equal(new URL(url).origin, 'https://sandbox.api.getsafepay.com');
  assert.equal(new URL(url).searchParams.get('tracker'), tracker.token);
  const sent = typeof calls[0].data === 'string' ? JSON.parse(calls[0].data) : calls[0].data;
  assert.equal(sent.amount, 110000);
  assert.equal(sent.currency, 'PKR');
  const verify = expected => api('DRIVER', 'POST', endpoint + '/verify', { verified: true }, expected);
  assert.equal((await verify(200)).verified, false);
  tracker.state = 'TRACKER_ENDED';
  quote.amount = 1;
  await verify(409);
  quote.amount = 110000;
  quote.currency = 'USD';
  await verify(409);
  quote.currency = 'PKR';
  tracker.token = 'other';
  await verify(409);
  tracker.token = 'track_test';
  assert.equal((await verify(200)).verified, true);
  assert.equal((await verify(200)).verified, true);
  assert.ok(calls.every(call => new URL(call.url).origin === 'https://sandbox.api.getsafepay.com'));
  const { request } = await api('DRIVER', 'GET', '/requests/' + job.id);
  assert.equal(request.paymentStatus, 'UNPAID');
  assert.equal(request.sandboxVerified, true);
  assert.equal(request.sandboxTracker, undefined);
  await api('DRIVER', 'POST', endpoint + '/checkout', {}, 409);
});

test('unverified phone cannot activate two-step login', async () => {
  await api('DRIVER', 'PATCH', '/profile', { privacySettings: { twoFactorEnabled: true } }, 400);
});

test('logout invalidates the session', async () => {
  await api('DRIVER', 'POST', '/auth/logout');
  await api('DRIVER', 'GET', '/auth/me', undefined, 401);
});
