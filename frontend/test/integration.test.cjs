const test = require('node:test');
const assert = require('node:assert/strict');
const { load, storage } = require('./load-client.cjs');
const session = load('@/services/session');
const client = load('@/services/client');
const {useVehiclesStore, syncVehicles} = load('@/store/vehiclesStore');
const {useAiStore} = load('@/store/aiStore');
const {useRequestStore} = load('@/store/requestStore');
const user = {role:'DRIVER', id:'driver', fullName:'Test', phone:'+923000000000', vehicles:[]};
const respond = (body, status=200) => Response.json(body, {status});

test('routes users by server role and mechanic approval', () => {
  assert.equal(session.landing(), '/language');
  assert.equal(session.landing(user), '/home');
  assert.equal(session.landing({role:'ADMIN'}), '/overview');
  const mechanic={role:'MECHANIC', verificationStatus:'PENDING'};
  assert.equal(session.landing(mechanic), '/mechanic/intro');
  assert.equal(session.landing({...mechanic, documents:{cnicFront:'submitted'}}), '/mechanic/review');
  assert.equal(session.landing({...mechanic, verificationStatus:'APPROVED'}), '/jobs');
});

test('staff form rejects a driver token', async () => {
  session.setVerification({staff:true});
  await assert.rejects(session.establish({user,token:'driver'}),/correct sign-in/);
  session.setVerification({staff:false});
  assert.equal(session.useSession.getState().user, undefined);
});

test('JSON calls carry backend session and preserve server errors', async () => {
  await session.establish({user, token:'local'});
  global.fetch = async (url, init) => {
    assert.equal(init.headers.Authorization, 'Bearer local');
    assert.equal(init.method, 'PATCH');
    assert.equal(JSON.parse(init.body).status, 'CANCELLED');
    return respond({message:'Already complete'},409);
  };
  await assert.rejects(client.api('/requests/test/status','PATCH',{status:'CANCELLED'}),/Already complete/);
});

test('saved vehicle maps backend fields and sets the primary vehicle', async () => {
  const vehicle = {type:'bike',make:'Test',model:'One',plate:'ABC',fuel:'Petrol',transmission:'Manual',year:'2020'};
  global.fetch = async (url,init) => {
    if(init.method==='POST'){
      const body=JSON.parse(init.body);
      assert.equal(body.plateNumber,vehicle.plate);
      assert.equal(body.vehicleType,'bike');
      assert.equal(body.transmission,'Manual');
      return respond({vehicle:{id:'vehicle1'}},201);
    }
    assert.ok(url.endsWith('/profile/vehicles/vehicle1/primary'));
    return respond({vehicles:[{...vehicle,id:'vehicle1',vehicleType:'Bike',plateNumber:'ABC',isPrimary:true}]});
  };
  await useVehiclesStore.getState().add(vehicle);
  assert.equal(useVehiclesStore.getState().activeId,'vehicle1');
  assert.deepEqual(useVehiclesStore.getState().vehicles[0],{...vehicle,id:'vehicle1'});
  syncVehicles([]);
  assert.equal(useVehiclesStore.getState().activeId,'');
});

test('a failed vehicle save leaves the list unchanged',async()=>{
  global.fetch=async()=>respond({message:'Duplicate'},400);
  await assert.rejects(useVehiclesStore.getState().add({plate:'AAA'}),/Duplicate/);
  assert.equal(useVehiclesStore.getState().vehicles.length,0);
});

test('AI symptoms use multipart without a manual boundary',async()=>{
  global.fetch=async(url,init)=>{
    assert.ok(url.endsWith('/ai/diagnose'));
    assert.equal(init.headers['Content-Type'],undefined);
    assert.equal(init.body.get('symptoms'),'battery');
    assert.equal(init.body.get('mode'),'image');
    return respond({diagnosis:{issue:'Battery'}});
  };
  const result=await useAiStore.getState().diagnose('describe','battery','Test');
  assert.equal(result.result.issue,'Battery');
});

for(const [mode,field,type] of [['photo','image','image/jpeg'],['sound','audio','audio/webm']]) {
  test(mode+' sends the selected file with the expected field and MIME type',async()=>{
    global.fetch=async(url,init)=>{
      if(url==='blob:sample')return new Response(new Blob(['sample'],{type}));
      assert.equal(init.body.get(field).type,type);
      assert.equal(init.body.get('mode'),mode==='photo'?'image':'sound');
      return respond({diagnosis:{issue:'Test'}});
    };
    await useAiStore.getState().diagnose(mode,'blob:sample','Test');
  });
}

test('AI outage does not invent a result',async()=>{
  const before=useAiStore.getState().recent;
  global.fetch=async()=>respond({message:'Offline'},503);
  await assert.rejects(useAiStore.getState().diagnose('describe','noise','Test'),/Offline/);
  assert.equal(useAiStore.getState().recent,before);
});

test('expired session clears private drafts and diagnoses',async()=>{
  useRequestStore.getState().patch({landmark:'test',point:{latitude:0,longitude:0}});
  global.fetch=async()=>respond({message:'Expired'},401);
  await assert.rejects(client.api('/auth/me'), /Expired/);
  assert.equal(session.useSession.getState().user,undefined);
  assert.equal(useRequestStore.getState().point,undefined);
  assert.equal(useRequestStore.getState().landmark,'');
  assert.deepEqual(useAiStore.getState().recent,[]);
  assert.equal(storage.has('rr.session'),false);
});

test('Firebase client files match each other, the Expo bundle IDs and the API example', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const {parseEnv} = require('node:util');
  const read = name => fs.readFileSync(path.join(__dirname,'..',name),'utf8');
  const web = parseEnv(read('.env.example'));
  const server = parseEnv(read('../backend/.env.example'));
  const {expo} = JSON.parse(read('app.json'));
  const android = JSON.parse(read(expo.android.googleServicesFile));
  const ios = read(expo.ios.googleServicesFile);
  const get = key => ios.match(new RegExp('<key>' + key + '</key>\\s*<string>([^<]+)</string>'))?.[1];
  const project = server.FIREBASE_PROJECT_ID;
  assert.ok(project);
  assert.equal(web.EXPO_PUBLIC_FIREBASE_PROJECT_ID, project);
  assert.equal(android.project_info.project_id, project);
  assert.equal(get('PROJECT_ID'), project);
  assert.equal(get('BUNDLE_ID'), expo.ios.bundleIdentifier);
  assert.ok(android.client.some(item => item.client_info.android_client_info.package_name === expo.android.package));
  assert.equal(get('GCM_SENDER_ID'), web.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID);
  assert.equal(android.project_info.project_number, web.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID);
  assert.ok(get('GOOGLE_APP_ID')?.startsWith('1:' + android.project_info.project_number + ':ios:'));
  assert.ok(web.EXPO_PUBLIC_FIREBASE_APP_ID.startsWith('1:' + android.project_info.project_number + ':web:'));
});

const route = load('@/services/route');
const point = { latitude: 31.52, longitude: 74.35 };
test('driving ETA orders coordinates correctly and rejects missing routes', async t => {
  const signal = new AbortController().signal;
  const server = t.mock.method(global,'fetch', async (url, init) => {
    assert.match(url,/driving\/74\.35000,31\.52000;74\.00000,31\.00000/);
    assert.equal(init.signal,signal);
    return respond({routes:[{duration:125,distance:1500,geometry:{coordinates:[[74.35,31.52],[74.162,31.289],[74,31]]}}]});
  });
  assert.deepEqual(await route.getRoute(point,{latitude:31,longitude:74},signal),{km:'1.5', minutes:3, midpoint:{longitude:74.16,latitude:31.29}});
  server.mock.mockImplementation(async()=>respond({routes:[]}));
  await assert.rejects(route.getRoute(point,point,signal),/No driving route/);
});
test('weather alerts handle poor visibility, storms and missing observations', async t => {
  const signal = new AbortController().signal;
  const current = { temperature_2m: 14, weather_code: 0, visibility: 450 };
  t.mock.method(global,'fetch',async()=>respond({current}));
  assert.equal((await route.getConditions(point,signal)).warning,'Reduced visibility');
  current.weather_code=95;
  assert.equal((await route.getConditions(point,signal)).warning,'Thunderstorm');
  current.visibility=null;
  await assert.rejects(route.getConditions(point,signal),/Weather unavailable/);
});
