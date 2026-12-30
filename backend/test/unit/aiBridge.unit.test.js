const { test } = require('node:test');
const assert = require('node:assert/strict');
const AiBridgeService = require('../../services/AiBridgeService');

test('AI service outages never generate a successful diagnosis', async (t) => {
  t.mock.method(global, 'fetch', async () => { throw new Error('offline'); });
  await assert.rejects(new AiBridgeService().diagnose({ symptoms: 'flat tire' }), { status: 503 });
});

test('invalid media or an empty form is rejected before calling AI', async (t) => {
  const fetchMock = t.mock.method(global, 'fetch', async () => {});
  const service = new AiBridgeService();
  await assert.rejects(service.diagnose({}), { status: 400 });
  await assert.rejects(service.diagnose({
    imageFile: { mimetype: 'image/png', buffer: Buffer.from('invalid') },
  }), { status: 400 });
  assert.equal(fetchMock.mock.callCount(), 0);
});

test('malformed AI results fail safely', async (t) => {
  t.mock.method(global, 'fetch', async () => Response.json({ success: true }));
  await assert.rejects(new AiBridgeService().diagnose({ symptoms: 'smoke' }), { status: 503 });
});
