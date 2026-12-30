const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { readdirSync } = require('node:fs');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const web = require('react-native-web');
const { load, platform } = require('./load-client.cjs');

// Render the real route components, isolating native hardware, navigation and network effects.
const noop = () => null;
const id = 'SR-1';
const nav = { push: noop, replace: noop, back: noop, canGoBack: () => true };
Object.assign(platform, {
  'react-native': web,
  'expo-router': { useRouter: () => nav, useFocusEffect: noop,
    useLocalSearchParams: () => ({ id }), Redirect: ({ href }) => React.createElement('a', { href }, 'redirect') },
  'react-native-safe-area-context': { SafeAreaView: web.View, useSafeAreaInsets: () => ({ top:0, bottom:0, left:0, right:0 }) },
  '@expo/vector-icons': { Ionicons: noop, MaterialCommunityIcons: noop },
  'expo-sms': {}, 'expo-location': {}, 'expo-image-picker': {}, 'expo-speech': {},
  'expo-audio': { RecordingPresets: { HIGH_QUALITY: {} }, useAudioRecorder: () => ({}),
    useAudioRecorderState: () => ({ durationMillis: 0, isRecording: false }) },
  '@/services/firebasePhoneAuth': {},
});
const createdAt = '2026-01-01T12:00:00Z';
const job = { id, createdAt, status:'COMPLETED', serviceType:'Flat Tire', location:{ address:'Lahore' },
  mechanicName:'Test mechanic', driverName:'Test driver', cost:'1000', securityFee:100, totalAmount:1100,
  driverId:'driver', mechanicId:id, paymentStatus:'UNPAID' };
const user = { id, createdAt, fullName:'Test User', phone:'+923000000871', city:'Lahore',
  vehicles:[], email:'test@example.invalid', verificationStatus:'APPROVED', phoneVerified:true,
  isActive:true, servicesOffered:[], role:'MECHANIC', documents:{ workshopPics:[] } };
let role;
const data = { request:job, requests:[job], user, users:[user], available:true, hasReviewed:false,
  messages:[{ id, createdAt, senderId:id, text:'On my way' }], unreadCount:1, stats:{},
  notifications:[{ id, createdAt, title:'Assigned', body:'A mechanic accepted' }],
  contacts:[{ id, name:"Test contact", relation:"Friend", phone:"+923000000873" }],
  tickets:[{ id, message:'Test', status:'OPEN', subject:'Support' }] };
const session = load('@/services/session');
session.useSession = Object.assign((select = v => v) => select({ user:{ ...user, role }, ready:true }), session.useSession);
load('@/hooks/useResource').useResource = endpoint => ({ data:endpoint ? data : undefined, refresh:noop, error:'' });
const ai = load('@/store/aiStore');
const store = ai.useAiStore;
ai.useAiStore = Object.assign((select = v => v) => select(store.getState()), store);
function render(route) {
  const component = load('@/app/' + route).default;
  assert.equal(typeof component, 'function');
  return renderToStaticMarkup(React.createElement(component));
}
const routes = readdirSync(path.resolve(__dirname,'../src/app'), { recursive:true })
  .filter(file => file.endsWith('.tsx') && !file.endsWith('_layout.tsx'));
const onboardingModule = load('@/store/onboardingStore');
const onboarding = onboardingModule.useOnboardingStore;
onboardingModule.useOnboardingStore = Object.assign((select = v => v) => select(onboarding.getState()), onboarding);
for (const language of ['en', 'ur']) {
  for (const file of routes) {
    const name = file.split(path.sep).join('/').slice(0,-4);
    test(language + ' web route ' + name, () => {
      onboarding.setState({ language });
      role = name.includes('admin') ? 'ADMIN' : name.includes('mechanic') ? 'MECHANIC' : 'DRIVER';
      if (name === 'ai/result') {
        load('@/store/aiStore').useAiStore.setState({ recent:[{ id, when:createdAt, vehicle:'Car', result:{
          issue:'Puncture', severity:'High', action:'Park', mechanic:'Tyre repair', recommendedService:'Flat Tire',
          modelEngine:'Symptom keywords' } }] });
      }
      const html = render(name);
      assert.ok(html.length > 0);
      assert.doesNotMatch(html, />NaN</);
      if (language === 'ur') {
      if (name === 'otp') assert.match(html, /6 ہندسوں کا کوڈ درج کریں/);
      if (name === 'mechanic/intro') assert.match(html, /نقد ادائیگیاں/);
      if (name === 'me/settings') assert.match(html, /دو مرحلوں میں لاگ ان/);
      return;
    }
      if (name === 'service/details') assert.match(html, /Test Safepay checkout/);
      if (name === 'me/settings') assert.match(html, /Turn on two-step login/);
      if (name === 'ai/result') assert.match(html, /Puncture/);
    });
  }
}
test('job actions reflect role and server status', () => {
  onboarding.setState({ language: 'en' });
  role = 'MECHANIC';
  for (const [status, action] of [['PENDING', /Accept job/], ['ACCEPTED', /Start work/], ['IN_PROGRESS', /Complete job/]]) {
    job.status = status;
    const html = render('service/details');
    assert.match(html, action);
    assert.doesNotMatch(html, /Confirm I paid cash/);
  }
  job.status = 'COMPLETED';
  role = 'ADMIN';
  assert.doesNotMatch(render('service/details'), /Confirm I paid cash|Test Safepay checkout/);
  role = 'DRIVER';
  job.paymentStatus = 'PAID';
  assert.doesNotMatch(render('service/details'), /Confirm I paid cash|Test Safepay checkout/);
  job.paymentStatus = 'UNPAID';
});

test('Urdu templates preserve values, punctuation and unmatched names', () => {
  const {translate} = load('@/i18n');
  assert.equal(translate('ur', '3 km away · Lahore'), '3 کلومیٹر دور · Lahore');
  assert.equal(translate('ur', 'Distance fee (2 km)'), 'فاصلے کی فیس (2 کلومیٹر)');
  assert.equal(translate('ur', 'Demo QA Driver'), 'Demo QA Driver');
});
