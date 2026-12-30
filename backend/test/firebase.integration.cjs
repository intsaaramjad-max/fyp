// Run only under the Firebase Auth emulator. No real project, SMS or user database.
const {before, after, test} = require('node:test');
const {randomUUID} = require('node:crypto');
const {once} = require('node:events');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const project = 'demo-roadrescue';
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099');
assert.equal(process.env.GCLOUD_PROJECT, project);
const db = 'roadrescue_test_' + randomUUID().replaceAll('-', '');
Object.assign(process.env, {
  NODE_ENV:'test', FIREBASE_PROJECT_ID:project, JWT_SECRET:randomUUID(),
  MONGODB_URI:'mongodb://127.0.0.1:27017/'+db
});
delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
const app = require('../server');
const {getAuth} = require('firebase-admin/auth');
const {initFirebaseAdmin} = require('../services/firebaseAdmin');
const emailOtp = require('../services/EmailOtp');
const inbox = new Map();
emailOtp.deliver = async (address, purpose, code) => inbox.set(address + purpose, code);
async function proof(email, idToken, purpose = 'signup') {
  const response = await request(apiRoot+'/auth/email/send',{email,idToken,purpose});
  assert.equal(response.emailCode,undefined);
  return {emailChallengeId:response.emailChallengeId,emailCode:inbox.get(email + purpose)};
}
const host = 'http://127.0.0.1:9099';
const phoneNumber = '+923000000871';
const login = {email:'firebase@example.invalid',password:randomUUID()};
let apiRoot, session;
async function request(url, body, status=200, method='POST', token) {
  const r=await fetch(url,{method,headers:{'Content-Type':'application/json',
      ...(token?{Authorization:'Bearer '+token}:{})},
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)});
  const data=await r.json();
  assert.equal(r.status,status,[method,new URL(url).pathname,data.message||data.error?.message||''].join(' '));
  return data;
}
function authCall(action,body,status=200){
  return request(host+'/identitytoolkit.googleapis.com/v1/accounts:'+action+'?key=demo-key',body,status);
}
async function otp(phone=phoneNumber,wrong=false) {
  const {sessionInfo}=await authCall('sendVerificationCode',{phoneNumber:phone});
  const {verificationCodes}=await request(host+'/emulator/v1/projects/'+project+'/verificationCodes',null,200,'GET');
  const entry=verificationCodes.find(c=>c.sessionInfo===sessionInfo && c.phoneNumber===phone);
  assert.ok(entry,'OTP issued by local Firebase');
  const code=wrong?String((Number(entry.code)+1)%1000000).padStart(6,'0'):entry.code;
  return authCall('signInWithPhoneNumber',{code,sessionInfo},wrong?400:200);
}
before(async()=>{
  await mongoose.connect(process.env.MONGODB_URI,{serverSelectionTimeoutMS:5000});
  assert.ok(initFirebaseAdmin().success);
  app.httpServer.listen(0,'127.0.0.1');
  await once(app.httpServer,'listening');
  apiRoot='http://127.0.0.1:'+app.httpServer.address().port+'/api';
});
after(async()=>{
  app.httpServer.close();
  if(mongoose.connection.name===db) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
test('Firebase rejects a wrong SMS code',async()=>{
  assert.ok((await otp(phoneNumber,true)).error);
});
test('phone OTP and Admin SDK create a driver, persist identity and reject duplicate phone',async()=>{
  const {idToken}=await otp();
  const signup={...login,idToken,...await proof(login.email,idToken),role:'DRIVER',fullName:'Firebase Driver'};
  session=await request(apiRoot+'/auth/firebase-register',signup,201);
  assert.equal(session.user.phone,phoneNumber);
  assert.equal(session.user.firebaseUid,undefined);
  assert.equal(session.user.phoneVerified,true);
  assert.equal(session.user.emailVerified,true);
  await request(apiRoot+'/auth/firebase-register',{...signup,email:'other@example.invalid',...await proof('other@example.invalid',idToken)},409);
});
test('Firebase phone signup keeps a new mechanic pending',async()=>{
  const {idToken}=await otp('+923000000872');
  const mechanic=await request(apiRoot+'/auth/firebase-register',{...login,email:'testmech@example.invalid',idToken,...await proof('testmech@example.invalid',idToken),role:'MECHANIC',fullName:'Firebase Mechanic'},201);
  assert.equal(mechanic.user.verificationStatus,'PENDING');
  await request(apiRoot+'/requests/pending',null,403,'GET',mechanic.token);
});
test('web phone confirmation signs out Firebase and exchanges the token through the app client',async()=>{
  const {load,platform} = require('../../frontend/test/load-client.cjs');
  // Node's default auth distribution does not implement phone credentials.
  const frontend = require('node:module').createRequire(require.resolve('../../frontend/package.json'));
  const manifest = frontend.resolve('@firebase/auth/package.json');
  const browser = require(manifest).exports['.'].browser.require;
  platform['firebase/auth'] = require(require('node:path').resolve(require('node:path').dirname(manifest),browser));
  global.__DEV__ = true;
  global.location = new URL('http://127.0.0.1:8081');
  Object.assign(process.env,{
    EXPO_PUBLIC_API_URL:apiRoot, EXPO_PUBLIC_AUTH_EMULATOR:'1',
    EXPO_PUBLIC_FIREBASE_PROJECT_ID:project, EXPO_PUBLIC_FIREBASE_API_KEY:'demo-key',
    EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN:project+'.firebaseapp.com',
    EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET:project+'.appspot.com',
    EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID:'123', EXPO_PUBLIC_FIREBASE_APP_ID:'demo-app',
  });
  const phone = load('@/services/firebasePhoneAuth');
  const auth = phone.getFirebaseAuth();
  assert.equal(auth.emulatorConfig.host,'127.0.0.1');
  const number = '+923000000873';
  const confirmation = await phone.requestPhoneCode(number, {
    type:'recaptcha', verify:async()=> 'emulator-only', _reset() {},
  });
  const {verificationCodes} = await request(host+'/emulator/v1/projects/'+project+'/verificationCodes',null,200,'GET');
  const {code} = verificationCodes.find(c => c.phoneNumber === number);
  const idToken = await phone.getVerifiedPhoneIdToken(confirmation,code);
  assert.equal(auth.currentUser,null);
  const client = load('@/services/client');
  assert.equal(client.base,apiRoot);
  const currentPassword = randomUUID();
  const email = 'web@example.invalid';
  const webSession = await client.api('/auth/firebase-register','POST',{
    ...await proof(email,idToken),idToken,role:'DRIVER',fullName:'Web Driver',email,password:currentPassword,
  });
  const state = load('@/services/session');
  await state.establish(webSession);
  assert.equal((await client.api('/auth/me')).user.phone,number);
  const newPassword = randomUUID();
  await client.api('/auth/change-password','PATCH',{currentPassword,newPassword});
  await assert.rejects(client.api('/auth/me'));
  assert.equal(state.useSession.getState().user,undefined);
  assert.ok((await client.api('/auth/login','POST',{email,password:newPassword})).token);
});
test('verified email login rejects a wrong code, supports recovery and rejects replay',async()=>{
  const email='web@example.invalid';
  const payload={email,purpose:'login',...await proof(email,null,'login')};
  const path=apiRoot+'/auth/email/verify';
  const wrong=(Number(payload.emailCode)+1)%1000000;
  await request(path,{...payload,emailCode:String(wrong).padStart(6,'0')},401);
  const logged=await request(path,payload);
  assert.equal(logged.user.email,email);
  await request(path,payload,401);
  const newPassword=randomUUID();
  await request(path,{...await proof(email,null,'recovery'),purpose:'recovery',email,newPassword});
  await request(apiRoot+'/auth/me',null,401,'GET',logged.token);
  assert.ok((await request(apiRoot+'/auth/login',{email,password:newPassword})).token);
});
test('two-step login rejects the other phone and prevents challenge reuse',async()=>{
  await request(apiRoot+'/profile',{privacySettings:{twoFactorEnabled:true}},200,'PATCH',session.token);
  const attempt=await request(apiRoot+'/auth/login',login);
  assert.equal(attempt.token,undefined);
  assert.equal(attempt.phone,phoneNumber);
  const path=apiRoot+'/auth/login/verify-phone';
  await request(path,{challengeId:attempt.challengeId,idToken:(await otp('+923000000872')).idToken},401);
  const {challengeId}=await request(apiRoot+'/auth/login',login);
  const payload={challengeId,idToken:(await otp()).idToken};
  const verified=await request(path,payload);
  assert.equal(verified.user.id,session.user.id);
  await request(path,payload,401);
});
test('password recovery revokes the prior session and preserves 2FA',async()=>{
  const newPassword=randomUUID();
  await request(apiRoot+'/auth/firebase-recover-password',{idToken:(await otp()).idToken,newPassword});
  await request(apiRoot+'/auth/me',null,401,'GET',session.token);
  await request(apiRoot+'/auth/login',login,400);
  const challenge=await request(apiRoot+'/auth/login',{...login,password:newPassword});
  assert.ok(challenge.requiresPhoneVerification);
});
test('disabled Firebase user cannot use an issued phone token',async()=>{
  const {idToken,localId}=await otp();
  await getAuth().updateUser(localId,{disabled:true});
  await request(apiRoot+'/auth/firebase-recover-password',{idToken,newPassword:randomUUID()},401);
});

test('native demo uses only the local emulator and passes phone and email proof to Express',async t=>{
  const {load,platform}=require('../../frontend/test/load-client.cjs');
  platform['@react-native-firebase/auth']={};
  const client=load('@/services/firebasePhoneAuth.native');
  global.__DEV__=true;
  t.mock.property(process,'env',{...process.env,EXPO_PUBLIC_AUTH_EMULATOR:'1',EXPO_PUBLIC_FIREBASE_PROJECT_ID:'other'});
  const phone='+923000000875';
  await assert.rejects(client.requestPhoneCode(phone),/local demo/);
  process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID=project;
  const challenge=await client.requestPhoneCode(phone);
  const {verificationCodes}=await request(host+'/emulator/v1/projects/'+project+'/verificationCodes',null,200,'GET');
  const code=verificationCodes.find(entry=>entry.sessionInfo===challenge.sessionInfo).code;
  const idToken=await client.getVerifiedPhoneIdToken(challenge,code);
  const email='native@example.invalid';
  const result=await request(apiRoot+'/auth/firebase-register',{
    email,idToken,password:randomUUID(),role:'DRIVER',fullName:'Native Test',...await proof(email,idToken),
  },201);
  assert.equal(result.user.phone,phone);
  assert.equal(result.user.emailVerified,true);
});
