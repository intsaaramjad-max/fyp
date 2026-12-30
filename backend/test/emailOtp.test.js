const { test } = require('node:test');
const assert = require('node:assert/strict');
const otp = require('../services/EmailOtp');
const deliver = otp.deliver.bind(otp);
const email = 'test@example.invalid';

test('email codes are bound to address, purpose and identity and expire after five attempts', async () => {
  let emailCode;
  otp.deliver = async (_, __, code) => { emailCode = code; };
  const proof = await otp.issue(email,'signup','user');
  assert.match(emailCode, /^\d{6}$/);
  await assert.rejects(otp.issue(email,'signup','user'), { status:429 });
  const input = { ...proof,emailCode };
  assert.throws(() => otp.consume(email,'login','user',input),{status:401});
  assert.throws(() => otp.consume('other@example.invalid','signup','user',input),{status:401});
  for (let i=0;i<5;i++) assert.throws(() => otp.consume(email,'signup','other',input),{status:401});
  assert.throws(() => otp.consume(email,'signup','user',input),{status:401});
});
test('expiry and resend invalidate earlier email codes', async t => {
  const now = Date.now();
  const time = t.mock.method(Date,'now',()=>now);
  let code;
  otp.deliver = async (_, __, value) => { code = value; };
  const first = { ...await otp.issue(email,'login','user'),emailCode:code };
  time.mock.mockImplementation(()=>now+61000);
  const next = { ...await otp.issue(email,'login','user'),emailCode:code };
  assert.throws(()=>otp.consume(email,'login','user',first),{status:401});
  time.mock.mockImplementation(()=>now+370000);
  assert.throws(()=>otp.consume(email,'login','user',next),{status:401});
});
test('delivery errors stay private and do not start resend cooldown',async()=>{
  otp.deliver = async ()=>{throw new Error('private transport error');};
  await assert.rejects(otp.issue(email,'recovery','user'),{status:503,message:/Email delivery/});
  otp.deliver = async ()=>{};
  assert.ok((await otp.issue(email,'recovery','user')).emailChallengeId);
  await assert.rejects(otp.issue('a@ex.com,b@ex.com','login','user'),{status:400});
});

test('custom domain delivery uses verified TLS and addresses only the intended inbox', async t => {
  const mailer = require('nodemailer');
  const render = mailer.createTransport({ jsonTransport: true });
  t.mock.property(process, 'env', { ...process.env, SMTP_HOST:'mail.example.invalid',
    SMTP_PORT:'587', SMTP_USER:'mailer', SMTP_PASS:'test', SMTP_FROM:'otp@example.invalid' });
  let config;
  let message;
  t.mock.method(mailer,'createTransport', options => {
    config = options;
    return { async sendMail(data) {
      message = JSON.parse((await render.sendMail(data)).message);
      return { accepted:[email] };
    }};
  });
  await deliver(email,'signup','012345');
  assert.equal(config.secure,false);
  assert.equal(config.requireTLS,true);
  assert.equal(config.tls.rejectUnauthorized,true);
  assert.deepEqual(message.to.map(item => item.address),[email]);
  assert.equal(message.from.address,process.env.SMTP_FROM);
  assert.match(message.text,/012345.*verify your email.*5 minutes/);
  process.env.SMTP_PORT='465';
  otp.transport();
  assert.equal(config.secure,true);
  process.env.SMTP_PORT='25';
  assert.throws(()=>otp.transport(),{status:503});
});
