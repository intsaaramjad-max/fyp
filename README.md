# RoadRescue AI

RoadRescue connects drivers, mechanics and administrators. A driver requests help by address or GPS pin. An approved mechanic accepts the job, shares a location during service, and enters the final cost. The driver can report paying cash and leave one review. The assigned mechanic confirms receipt.

## Project structure

| Folder | Contents |
| --- | --- |
| `frontend/` | React Native app using Expo SDK 58 for Android, iOS and web with Expo Router, TypeScript, Zustand and client tests |
| `backend/` | Node.js and Express API, MongoDB and Mongoose models, Socket.IO and admin tools. See [API reference](backend/API.md). |
| `ai-models/` | FastAPI, vehicle image classifier, audio and text rules, face detection and comparison. See [model notes](ai-models/models/README.md). |

This is a source delivery. Keep the included Firebase client identifiers for the existing project or replace all client configuration together for a new project.

## Contents

- [First run on Windows](#first-run-on-windows)
  - [Domain email OTP](#domain-email-otp)
  - [Start three terminals](#start-three-terminals)
  - [Windows Android build notes](#windows-android-build-notes)
  - [Reproduce the Android emulator APK](#reproduce-the-android-emulator-apk)
- [Try the app locally without SMS](#try-the-app-locally-without-sms)
- [Firebase phone login and local verification](#firebase-phone-login-and-local-verification)
- [Safepay test checkout](#safepay-test-checkout)
- [Tests and builds](#tests-and-builds)
  - [Verification record](#verification-record)
  - [Phase 01 coverage and handoff](#phase-01-coverage-and-handoff)
- [Delivery and deployment](#delivery-and-deployment)

## First run on Windows

Use Node 24.12 or newer in the Node 24 line, npm, Python 3.14 x64 and MongoDB 8. All commands start at the repository root. On a fresh copy, run these once in PowerShell.

```powershell
npm.cmd ci --prefix frontend
npm.cmd ci --prefix backend
python -m venv ai-models\.venv
ai-models\.venv\Scripts\python.exe -m pip install -r ai-models\requirements.txt
if (!(Test-Path frontend\.env)) { Copy-Item frontend\.env.example frontend\.env }
if (!(Test-Path backend\.env)) { Copy-Item backend\.env.example backend\.env }
```

1. Start local MongoDB or configure `MONGODB_URI` in `backend/.env`. The server uses `roadrescue_db`. Set `JWT_SECRET`, `BANK_DETAILS_KEY` and `AI_SERVICE_API_KEY` to separate random values. Run `node -p "require('node:crypto').randomBytes(32).toString('hex')"` separately for each. Keep the 64-character hexadecimal bank encryption key stable and backed up separately. Losing it makes stored account details unreadable.
2. Use the same Firebase project for the frontend web config, the two native client configuration files and `FIREBASE_PROJECT_ID`. Set `GOOGLE_APPLICATION_CREDENTIALS` to the absolute path of a protected Firebase Admin service account file outside the repository or configure Application Default Credentials. Enable phone sign-in and authorize the web domain. Registration requires Firebase phone proof and email verification. Configure SMTP below. Two-factor login and phone recovery require Firebase as well. Password-only login for an existing account and local tests work separately.
3. In `frontend/.env`, use `EXPO_PUBLIC_API_URL=http://localhost:5000/api` for local web. Android emulator debug builds translate localhost to `10.0.2.2`. For phones or hosted clients, set a reachable HTTPS API URL ending in `/api` before bundling. Keep private credentials out of all `EXPO_PUBLIC_` values.

### Domain email OTP

In `backend/.env` set the following values from the domain mail provider. Use a valid sender mailbox authorized by that provider. Keep the password on the server. Wrap values containing spaces or # in quotes.

```
SMTP_HOST=mail.example.com
SMTP_PORT=587
SMTP_USER=otp@example.com
SMTP_PASS=
SMTP_FROM=otp@example.com
```

Port 587 requires STARTTLS. Port 465 uses implicit TLS. Run `npm.cmd run smtp:check --prefix backend` to verify authentication without mailing anyone, then restart the API. Test signup with an inbox you control and check the spam folder and sender authentication if mail is delayed. The launcher for the isolated demo always delivers to its terminal.

After phone verification, request the email code and enter all six digits. Each code is tied to one address, purpose and identity. It expires after five minutes or five failed attempts. Resend is available after 60 seconds and replaces the previous code. Verified drivers and mechanics can choose email code login and password reset. Two-step accounts still need phone verification and must use phone recovery. Admin login uses a password. Existing unverified accounts can continue with their password.

### Start three terminals

**1. AI service** — the following command passes only the shared AI key from the backend configuration. The API listens on loopback.

```powershell
$env:AI_SERVICE_API_KEY = node --env-file=backend/.env -p "process.env.AI_SERVICE_API_KEY"
ai-models\.venv\Scripts\python.exe -m uvicorn main:app --app-dir ai-models --host 127.0.0.1 --port 8000
```

**2. API and realtime server**

```powershell
npm.cmd start --prefix backend
```

**3. Web client**

```powershell
npm.cmd run web --prefix frontend
```

Open [the web app](http://localhost:8081). Check [backend health](http://localhost:5000/) and [model health](http://127.0.0.1:8000/). Confirm `tfliteLoaded` is true. To create the initial administrator, run `node backend/scripts/createAdmin.js` in an interactive terminal.

For a native app use a development build with React Native Firebase. Run `npx expo run:android` from `frontend` with Android SDK tooling, or `npx expo run:ios` on a Mac with Xcode. Check permissions, GPS, microphone, camera, dialer and real SMS on physical devices before release.

### Windows Android build notes

The SDK 58 build requests Android platform 37, Build Tools 37.0.0 and NDK 27.1.12297006. Install these in Android Studio if Gradle cannot download them. Use a short checkout path when possible. Make sure `JAVA_HOME` points to the Android Studio JDK and `ANDROID_HOME` points to the Android SDK.

If Gradle on Windows reports `Unable to establish loopback connection` with `UnixDomainSockets.connect`, this session-only workaround uses the JDK's TCP fallback. It does not require a machine-wide settings change. Run from the repo root.

```powershell
$oldJavaOptions = $env:JAVA_TOOL_OPTIONS
try {
  $env:JAVA_TOOL_OPTIONS = '-Djdk.net.unixdomain.tmpdir="' + (Join-Path $PWD 'frontend\android\.gradle\local-build-sockets\temporary') + '"'
  npm.cmd run android --prefix frontend
} finally {
  $env:JAVA_TOOL_OPTIONS = $oldJavaOptions
}
```

### Reproduce the Android emulator APK

Use a short source path on Windows. With the dependencies installed and environment set as above, run the following in a fresh checkout. The Gradle init script fixes Windows short-name C++ linking and long CMake object paths. Port 8082 is for the isolated demo.

```powershell
Set-Location frontend
npx.cmd expo prebuild --platform android --no-install
Set-Location android
.\gradlew.bat app:assembleDebug -PreactNativeArchitectures=x86_64 -PreactNativeDevServerPort=8082 --max-workers=2 --init-script ..\windows-link.gradle
Set-Location ..\..
```

Start a stock Android x86_64 emulator. Run `npm.cmd run demo:android --prefix backend` at the repository root. Wait for Metro on 8082, install the supplied debug APK or `frontend/android/app/build/outputs/apk/debug/app-debug.apk` and open RoadRescue. This development build needs Metro running. The emulator connects to the host at `10.0.2.2`. Use the regular web demo separately.

## Try the app locally without SMS

With MongoDB and the AI terminal running, open another PowerShell window at the repository root. Use Node 24 and keep ports 5001, 8082 and 9099 free.

```powershell
npm.cmd run demo --prefix backend
```

The first run downloads Firebase CLI 14.22.0 through npm. Wait for Metro, then open [the isolated demo](http://127.0.0.1:8082). Select a role, use a synthetic Pakistani mobile number and read the test phone OTP in that terminal. On the registration form, enter a synthetic email address and select **Send email code**. Read the code from **Local email inbox** in the same terminal. The same terminal prints a random temporary staff login. Use a private window for a second role. Use synthetic documents only. The demo keeps its own database and upload directory and removes them on normal shutdown. Stop with Ctrl+C. An abrupt process kill may leave temporary files or a database prefixed `roadrescue_test_`. Sandbox checkout is disabled in this demo. The normal web client on port 8081 uses the configured project.

## Firebase phone login and local verification

For an existing Firebase-linked driver or mechanic, open Settings and enable two-step login. A successful password change signs out existing sessions. Signup and phone recovery use phone OTP. The mobile client uses native Firebase Auth. The browser uses the Firebase JS SDK and reCAPTCHA.

To test without SMS costs, start MongoDB, install both Node projects, then run the following from the repository root. This starts and stops the local Auth emulator on port 9099. With the Firebase CLI already installed, `npm.cmd run test:firebase` from `backend` runs the same tests.

```powershell
Set-Location backend
npx.cmd --yes firebase-tools@14.22.0 emulators:exec --only auth --project demo-roadrescue "node --test test/firebase.integration.cjs"
Set-Location ..
```

The suite uses an isolated Express listener and disposable database, requests emulator OTPs and verifies them through the Firebase browser and Admin SDKs. It simulates the CAPTCHA response. Keep all emulator variables out of production. The API accepts only the loopback emulator with the demo project in test mode. For live use, follow [Firebase Admin setup](https://firebase.google.com/docs/admin/setup), register Android signing fingerprints and configure iOS APNs credentials. Verify a real SMS on a signed build. No private Firebase credentials are bundled.

## Safepay test checkout

To test Pakistani card payments, enter sandbox values from your Safepay merchant dashboard in `SAFEPAY_SANDBOX_SECRET_KEY` and `SAFEPAY_SANDBOX_MERCHANT_KEY` in `backend/.env`. Set `SAFEPAY_RETURN_URL` to the web client origin, such as `http://localhost:8081`. Restart the API.

1. As the driver, open a completed, unpaid request. Select **Test Safepay checkout** and use a provider test card.
2. Return to the same request and tap **Verify sandbox payment**. On mobile, return to the app manually if the browser opens a separate web session.
3. Check for the sandbox confirmation. The API checks the stored tracker, PKR currency, total in paisa and completed state with Safepay. The cash bill stays unpaid until cash is confirmed.

The controls are hidden when keys are missing or the API runs in production. Automated tests use the [official SDK](https://github.com/getsafepay/node-core) with simulated network responses. A merchant sandbox transaction is still required to verify the provider round trip.

## Tests and builds

```powershell
npm.cmd run typecheck --prefix frontend
npm.cmd run lint --prefix frontend
npm.cmd test --prefix frontend
npm.cmd test --prefix backend
ai-models\.venv\Scripts\python.exe -m unittest discover -s ai-models -v
ai-models\.venv\Scripts\python.exe ai-models\integration.py
Set-Location frontend
npx.cmd expo export --platform all
```

The integration suite needs both Node installs and a local MongoDB on `127.0.0.1:27017`. It starts temporary HTTP and AI listeners, creates synthetic users in a randomly named `roadrescue_test_` database and removes just that database at teardown. It checks login, profiles, vehicles, approval, matching, chat, call signaling and chunk relay, GPS, payment, earnings, feedback, tickets, notifications, AI, cancellation and logout. Unit tests simulate Firebase identity claims. Frontend tests use isolated storage and HTTP fixtures to check routing, errors, vehicles, multipart requests and session cleanup.

### Verification record

| Check | Result | Scope |
| --- | ---: | --- |
| Frontend | 115 passed | 50 screens in both English and Urdu using React Native Web fixtures, routing, sessions, stores, uploads, API calls, location and weather fixtures |
| Backend | 137 passed | Authorization, validation, documents, sessions, email codes, Firebase mocks, API and AI errors |
| AI | 11 passed | CPU model loading, TFLite, audio decoding and error handling |
| Integration | 16 passed | Client stores, Express, disposable MongoDB, Socket.IO chat and read receipts, GPS, dispatch, contacts, encrypted bank details, AI and simulated checkout |
| Firebase | 9 passed | Local Auth emulator, web and Admin SDKs, native demo adapter in Node, signup, OTP failure, recovery, two-factor and disabled user checks |
| SMTP | Loopback passed | Local TLS test server received OTP email on 465 and 587. Domain delivery requires credentials and an inbox test. |
| Expo | Passed | TypeScript, ESLint, Android, iOS and web exports |
| Android | Debug APK built and installed | React Native main component started on the x86_64 Android 16 emulator. A physical phone and signed release remain untested. |

The 288 automated tests use Node 24 and Python 3.14. The demo launcher also passed a temporary staff login, CORS and web bundle check. Earlier browser checks covered the three roles, phone signup, address pickup, chat, job completion, review, admin metrics and symptom notes. Later email and cash receipt changes were verified through automated flows. Screen rendering tests use fixtures and do not perform every gesture on a device.

### Phase 01 coverage and handoff

| Backlog | Implemented workflow and limits |
| --- | --- |
| PB-01–04 | Driver and mechanic signup, phone and email codes, resend and failure handling, login, logout and recovery. Staff sign in separately. |
| PB-05–07 | Profile, vehicles and private emergency contacts. Long press a contact to remove it. |
| PB-08–12 | Mechanic CNIC front and back, licence, utility bill, police certificate and five workshop photos. Three face views are compared with the CNIC. Approval requires all documents, a match and manual admin review. Tests include rejection of non-faces and simulated approval data. No real identity has been certified. Bank data is encrypted, masked and removable. No digital payouts. |
| PB-13–18 | Address or GPS requests, issue selection, nearby notifications, manual accept and decline. An online mechanic can share a dispatch pin and opt into one nearby job within 15 minutes. |
| PB-19–21 | Photo classification and suggestions, symptom matching and audio analysis. Results are advisory. |
| PB-22–24, PB-38 | Mechanic opts into foreground GPS updates about every 12 seconds. Map viewers opt into sending coordinates to OpenStreetMap, OSRM and Open-Meteo. ETA excludes traffic. Weather alerts sample pickup and a point along the route when available. These alerts do not cover every hazard, closure or security risk. Provider responses were tested with fixtures. Check live GPS and provider availability before release. |
| PB-25–26 | Persistent chat, Socket.IO, read receipts and polling. Voice shortcuts use the device dialer. The API also supports tested call signaling and audio relay, with no in-app VoIP interface. |
| PB-27–31 | Completion, repair summary, distance and repair charges, security fee, driver report, mechanic receipt and transaction history. Safepay test status is separate. |
| PB-32–36 | Rating, review, trust score, admin dashboard, suspension, service and performance reports. |
| PB-37 | Emergency contacts and dialer shortcuts. Prepare a location SMS for a saved contact, review it and press Send in the messaging app. No automatic SMS dispatch. |
| PB-39–40 | In-app updates for requests, verification, arrival, completion and cash receipt. Background push is outside this build. |

## Delivery and deployment

- Use `frontend` as the web build root and `npm run build` to create `dist`. The native exports are JavaScript bundles. Signed APK, AAB and IPA builds require separate signing and device checks.
- Host Express as a persistent process with WebSocket support, private durable storage for `backend/uploads` and HTTPS. In production set `NODE_ENV=production` and `CORS_ORIGINS` to exact comma-separated browser origins. Keep FastAPI private. Login challenges, rate limits and call state currently live in one Node process.
- Existing databases should be checked for duplicate feedback per request before applying the unique request index. Back up existing data before deploying.
- Real payments use cash. The stored security fee is 10% of the service cost, rounded to the nearest rupee. The driver total includes it. The mechanic's earnings use the service charge. Notifications are in-app. The app does not send background push messages.
- Image results are tentative. Audio uses waveform measurements and text uses keyword matching. The face checks estimate similarity and movement. Model accuracy and resistance to spoofing require separate evaluation. Keep human review for mechanic approval.
- Keep `.env`, service accounts, private uploads, development caches and build outputs out of source deliveries.

Developed by Intsaar Amjad · Software Engineering Final Year Project
