// Start with npm run demo. This launcher only accepts the local Firebase demo project.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const project = 'demo-roadrescue';
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099');
assert.equal(process.env.GCLOUD_PROJECT, project);
const frontend = path.resolve(__dirname, '../../frontend');
const web = 'http://127.0.0.1:8082';
const db = 'roadrescue_test_' + randomUUID().replaceAll('-', '');
const settings = path.join(__dirname, '..', '.env');
const config = fs.existsSync(settings) ? require('dotenv').parse(fs.readFileSync(settings)) : {};
const uploadDir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'rr-demo-'));
Object.assign(process.env, {
  NODE_ENV: 'test', FIREBASE_PROJECT_ID: project, JWT_SECRET: randomUUID(), CORS_ORIGINS: web,
  MONGODB_URI: 'mongodb://127.0.0.1:27017/' + db, TEST_UPLOAD_DIR: uploadDir,
  BANK_DETAILS_KEY: require('node:crypto').randomBytes(32).toString('hex'),
  AI_SERVICE_API_KEY: config.AI_SERVICE_API_KEY || '', AI_SERVICE_URL: 'http://127.0.0.1:8000',
  SAFEPAY_SANDBOX_SECRET_KEY: '', SAFEPAY_SANDBOX_MERCHANT_KEY: '',
});
delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
// An isolated demo never opens an SMTP connection.
require('../services/EmailOtp').deliver = async (email, purpose, code) => {
  console.log('Local email inbox', email, purpose, code);
};
const app = require('../server');
const { attachSocketServer } = require('../realtime/socketServer');
const { initFirebaseAdmin } = require('../services/firebaseAdmin');
let metro, io, closing;
function close() {
  return closing ??= (async () => {
    if (metro && metro.exitCode === null) metro.kill();
    if (io) await io.close();
    if (mongoose.connection.name === db && mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
    }
    await mongoose.disconnect();
    try {
      for (const file of fs.readdirSync(uploadDir)) fs.unlinkSync(path.join(uploadDir, file));
      fs.rmdirSync(uploadDir);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  })();
}
async function main() {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  assert.ok(initFirebaseAdmin().success);
  const admin = 'admin@example.invalid';
  const password = randomUUID();
  await require('../models/User').create({
    id:'demo-admin', fullName:'Local Admin', email:admin, role:'ADMIN',
    password:await bcrypt.hash(password, 10), phone:'+923000000870',
  });
  io = attachSocketServer(app.httpServer, new Set([web]));
  app.set('io', io);
  app.httpServer.listen(5001, '127.0.0.1');
  await once(app.httpServer, 'listening');
  const env = { ...process.env };
  for (const name of ['JWT_SECRET', 'AI_SERVICE_API_KEY', 'MONGODB_URI', 'TEST_UPLOAD_DIR', 'BANK_DETAILS_KEY',
    'SMTP_HOST', 'SMTP_USER', 'SMTP_PORT', 'SMTP_PASS', 'SMTP_FROM']) delete env[name];
  Object.assign(env, {
    NODE_ENV:'development', CI:'1', EXPO_OFFLINE:'1', EXPO_NO_TELEMETRY:'1',
    EXPO_PUBLIC_API_URL:'http://127.0.0.1:5001/api', EXPO_PUBLIC_AUTH_EMULATOR:'1',
    EXPO_PUBLIC_FIREBASE_PROJECT_ID:project, EXPO_PUBLIC_FIREBASE_API_KEY:'demo-key',
    EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN:project+'.firebaseapp.com',
    EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET:project+'.appspot.com',
    EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID:'123', EXPO_PUBLIC_FIREBASE_APP_ID:'demo-app',
  });
  // Keep the server bound to loopback. The stock Android emulator addresses its host via 10.0.2.2.
  if (process.argv.includes('--android')) env.REACT_NATIVE_PACKAGER_HOSTNAME = '10.0.2.2';
  metro = spawn(process.execPath, ['node_modules/expo/bin/cli', 'start', '--localhost',
    '--port', '8082', '--max-workers', '1'], { cwd:frontend, env, stdio:'inherit' });
  const exit = once(metro, 'exit');
  if (process.argv.includes('--check')) {
    const login = await fetch('http://127.0.0.1:5001/api/auth/login', {
      method:'POST', headers:{ Origin:web, 'Content-Type':'application/json' },
      body:JSON.stringify({email:admin,password}),
    });
    assert.equal(login.headers.get('access-control-allow-origin'), web);
    assert.equal((await login.json()).user.role, 'ADMIN');
    let page;
    for (let i = 0; i < 120 && metro.exitCode === null; i++) {
      try {
        page = await fetch(web, { headers:{ Accept:'text/html' } });
        if (page.ok) break;
      } catch { /* Metro is still starting. */ }
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    assert.ok(page?.ok, 'Metro did not serve the demo');
    const link = (await page.text()).match(/src="([^"]+\.bundle[^"]*)"/)?.[1];
    assert.ok(link, 'Web bundle URL missing');
    const bundle = await fetch(new URL(link.replaceAll('&amp;', '&'), web), {signal:AbortSignal.timeout(150000)});
    assert.ok(bundle.ok, 'Development web bundle failed');
    const source = await bundle.text();
    assert.ok(source.includes('http://127.0.0.1:5001/api') && source.includes('demo-key'));
    console.log('Demo staff login, CORS and web bundle passed.');
    return;
  }
  console.log('Demo only. Open ' + web + ' when Metro is ready. Use synthetic data. OTPs appear here.');
  console.log('Temporary staff login', admin, password);
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
  const [code] = await exit;
  if (code && !closing) throw new Error('Metro stopped with code ' + code);
}
main().catch(error => {
  console.error('Demo failed', error.message);
  process.exitCode = 1;
}).finally(close);
