# RoadRescue AI

RoadRescue connects drivers, mechanics, and administrators in one platform. A driver requests help by address or GPS pin, an approved mechanic accepts the job, shares their location during service, and enters the final cost. The driver can report paying cash and leave one review, and the assigned mechanic confirms receipt.

| Folder | Contents |
| --- | --- |
| **`frontend/`** | React Native app using Expo SDK 58 for Android, iOS, and web with Expo Router, TypeScript, Zustand, and client tests. |
| **`backend/`** | Node.js and Express API, MongoDB and Mongoose models, Socket.IO, and admin tools. See [API reference](https://www.google.com/search?q=backend/API.md). |
| **`ai-models/`** | FastAPI service, vehicle image classifier, audio and text rules, face detection, and face comparison. See [model notes](https://www.google.com/search?q=ai-models/models/README.md). |

> **Note:** This is a source delivery. Keep the included Firebase client identifiers for the existing project, or replace all client configuration files together for a new project.

---

## First Run on Windows

**Prerequisites:** Node 24.12+, npm, Python 3.14 (x64), and MongoDB 8. Run these commands once in PowerShell from the repository root:

```powershell
npm.cmd ci --prefix frontend
npm.cmd ci --prefix backend
python -m venv ai-models\.venv
ai-models\.venv\Scripts\python.exe -m pip install -r ai-models\requirements.txt
if (!(Test-Path frontend\.env)) { Copy-Item frontend\.env.example frontend\.env }
if (!(Test-Path backend\.env)) { Copy-Item backend\.env.example backend\.env }

```

### Environment Configuration

1. **Database & Security Keys (`backend/.env`):**
* Start local MongoDB or configure `MONGODB_URI` (uses `roadrescue_db`).
* Set `JWT_SECRET`, `BANK_DETAILS_KEY`, and `AI_SERVICE_API_KEY` to separate random 64-character hex values by running:
```powershell
node -p "require('node:crypto').randomBytes(32).toString('hex')"

```


* *Important:* Keep `BANK_DETAILS_KEY` stable and backed up separately. Losing it makes stored bank account details unreadable.


2. **Firebase Setup:**
* Use the same Firebase project across the frontend web config, the two native client configuration files, and `FIREBASE_PROJECT_ID`.
* Set `GOOGLE_APPLICATION_CREDENTIALS` to the absolute path of a protected Firebase Admin service account file outside the repository (or use Application Default Credentials).
* Enable Phone Sign-In and authorize your web domain. Registration, two-factor login, and phone recovery require Firebase. (Password-only login for existing accounts and local tests work separately.)


3. **Frontend API URL (`frontend/.env`):**
* Set `EXPO_PUBLIC_API_URL=http://localhost:5000/api` for local web.
* Android emulator debug builds automatically translate `localhost` to `10.0.2.2`.
* For physical phones or hosted clients, set a reachable HTTPS URL ending in `/api`. Never put private credentials in `EXPO_PUBLIC_` variables.



### Domain Email OTP

Configure SMTP credentials in `backend/.env` using a valid sender mailbox (wrap values containing spaces or `#` in quotes):

```env
SMTP_HOST=mail.example.com
SMTP_PORT=587
SMTP_USER=otp@example.com
SMTP_PASS=
SMTP_FROM=otp@example.com

```

* Port `587` requires STARTTLS; port `465` uses implicit TLS.
* Verify authentication without sending an email by running:
```powershell
npm.cmd run smtp:check --prefix backend

```


* **OTP Rules:** Each 6-digit code is tied to one address, purpose, and identity. It expires after 5 minutes or 5 failed attempts, and resend is available after 60 seconds. Verified drivers and mechanics can use email code login and password reset. Two-step accounts still require phone verification. Admin login uses a password.

---

## Starting the Application (3 Terminals)

**1. AI Service** (listens on loopback using the shared key from `backend/.env`):

```powershell
$env:AI_SERVICE_API_KEY = node --env-file=backend/.env -p "process.env.AI_SERVICE_API_KEY"
ai-models\.venv\Scripts\python.exe -m uvicorn main:app --app-dir ai-models --host 127.0.0.1 --port 8000

```

**2. API and Realtime Server:**

```powershell
npm.cmd start --prefix backend

```

**3. Web Client:**

```powershell
npm.cmd run web --prefix frontend

```

* **URLs:** [Web App](http://localhost:8081) · [Backend Health](http://localhost:5000/) · [Model Health](http://127.0.0.1:8000/) (confirm `tfliteLoaded` is `true`).
* **Initial Admin:** Run `node backend/scripts/createAdmin.js` in an interactive terminal.
* **Native Builds:** Use a development build with React Native Firebase (`npx expo run:android` from `frontend/` with Android SDK, or `npx expo run:ios` on macOS with Xcode). Verify permissions, GPS, microphone, camera, dialer, and SMS on physical devices before release.

---

## Android Build & Emulator Notes (Windows)

Expo SDK 58 requests **Android platform 37**, **Build Tools 37.0.0**, and **NDK 27.1.12297006**. Use a short checkout path, and ensure `JAVA_HOME` points to the Android Studio JDK and `ANDROID_HOME` points to the Android SDK.

### Loopback Socket Workaround

If Gradle reports `Unable to establish loopback connection` with `UnixDomainSockets.connect`, use this session-only TCP fallback from the repo root:

```powershell
$oldJavaOptions = $env:JAVA_TOOL_OPTIONS
try {
  $env:JAVA_TOOL_OPTIONS = '-Djdk.net.unixdomain.tmpdir="' + (Join-Path $PWD 'frontend\android\.gradle\local-build-sockets\temporary') + '"'
  npm.cmd run android --prefix frontend
} finally {
  $env:JAVA_TOOL_OPTIONS = $oldJavaOptions
}

```

### Reproduce the Android Emulator APK

```powershell
Set-Location frontend
npx.cmd expo prebuild --platform android --no-install
Set-Location android
.\gradlew.bat app:assembleDebug -PreactNativeArchitectures=x86_64 -PreactNativeDevServerPort=8082 --max-workers=2 --init-script ..\windows-link.gradle
Set-Location ..\..

```

Start an Android `x86_64` emulator, run `npm.cmd run demo:android --prefix backend`, wait for Metro on port `8082`, and install `frontend/android/app/build/outputs/apk/debug/app-debug.apk`.

---

## Try Locally Without SMS (Isolated Demo)

With MongoDB and the AI terminal running (and ports `5001`, `8082`, and `9099` free), run:

```powershell
npm.cmd run demo --prefix backend

```

* First run downloads Firebase CLI `14.22.0` via npm.
* Open [the isolated demo](http://127.0.0.1:8082) once Metro starts.
* Use synthetic Pakistani mobile numbers and emails; read test phone OTPs, email codes (**Local email inbox**), and the temporary staff login directly from the terminal.
* Use a private window for a second role. The demo uses its own database and upload directory and cleans them up on normal shutdown (`Ctrl+C`). Sandbox checkout is disabled in this demo.

---

## Firebase Phone Login & Safepay Testing

### Firebase Auth Emulator

Test phone OTP without SMS costs (requires MongoDB and both Node installs):

```powershell
Set-Location backend
npx.cmd --yes firebase-tools@14.22.0 emulators:exec --only auth --project demo-roadrescue "node --test test/firebase.integration.cjs"
Set-Location ..

```

*(If Firebase CLI is already installed globally, run `npm.cmd run test:firebase` inside `backend`.)*

### Safepay Sandbox Checkout

Add `SAFEPAY_SANDBOX_SECRET_KEY`, `SAFEPAY_SANDBOX_MERCHANT_KEY`, and `SAFEPAY_RETURN_URL` (e.g., `http://localhost:8081`) to `backend/.env`, then restart the API:

1. As the driver, open a completed, unpaid request, tap **Test Safepay checkout**, and pay with a provider test card.
2. Return to the request and tap **Verify sandbox payment**.
3. The API verifies the tracker, PKR currency, paisa total, and completed state with Safepay. Cash bills remain unpaid until cash receipt is confirmed.

*(Controls are hidden when keys are missing or `NODE_ENV=production`.)*

---

## Tests & Builds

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

### Verification Record (288 Automated Tests)

| Check | Result | Scope |
| --- | --- | --- |
| **Frontend** | 115 passed | 50 screens (English/Urdu) via RN Web fixtures, routing, sessions, stores, uploads, API, location & weather |
| **Backend** | 137 passed | Authorization, validation, documents, sessions, email codes, Firebase mocks, API & AI errors |
| **AI** | 11 passed | CPU model loading, TFLite, audio decoding & error handling |
| **Integration** | 16 passed | Client stores, Express, disposable MongoDB, Socket.IO chat/receipts, GPS, dispatch, contacts, encrypted bank details, AI & simulated checkout |
| **Firebase** | 9 passed | Local Auth emulator, web/Admin SDKs, signup, OTP failure, recovery, 2FA & disabled user checks |
| **SMTP** | Loopback passed | Local TLS test server received OTP emails on ports `465` and `587` |
| **Expo** | Passed | TypeScript, ESLint, Android, iOS, and web exports |
| **Android** | APK built & installed | Main component started on `x86_64` Android 16 emulator (physical phone untested) |

---

## Phase 01 Coverage & Handoff

| Backlog | Implemented Workflow & Limits |
| --- | --- |
| **PB-01–04** | Driver/mechanic signup, phone & email codes, resend/failure handling, login, logout, and recovery. Separate staff login. |
| **PB-05–07** | Profile, vehicles, and private emergency contacts (long press to remove). |
| **PB-08–12** | Mechanic CNIC (front/back), licence, utility bill, police certificate, 5 workshop photos, and 3 face views compared with CNIC. Requires all docs, match, and manual admin review. Bank data is encrypted, masked, and removable (no digital payouts). |
| **PB-13–18** | Address/GPS requests, issue selection, nearby alerts, manual accept/decline. Online mechanics can share a dispatch pin and opt into one nearby job within 15 minutes. |
| **PB-19–21** | Advisory photo classification, symptom matching, and audio analysis. |
| **PB-22–24, PB-38** | Foreground mechanic GPS updates (~12s). Map viewers opt into sending coordinates to OpenStreetMap, OSRM, and Open-Meteo (ETA excludes traffic; weather alerts sample pickup/route). |
| **PB-25–26** | Persistent chat, Socket.IO, read receipts, and polling. Voice uses device dialer (API supports call signaling/audio relay without an in-app VoIP UI). |
| **PB-27–31** | Completion, repair summary, distance/repair charges, security fee, driver report, mechanic receipt, and history. Separate Safepay test status. |
| **PB-32–36** | Rating, review, trust score, admin dashboard, suspension, and service/performance reports. |
| **PB-37** | Emergency contacts and dialer shortcuts. Prepares a location SMS for review before manual send. |
| **PB-39–40** | In-app updates for requests, verification, arrival, completion, and cash receipt (no background push). |

---

## Delivery & Deployment

* **Web Build:** Set `frontend` as the build root and run `npm run build` to output `dist`. Native exports are JS bundles; signed APK/AAB/IPA builds require separate signing and device testing.
* **Backend Hosting:** Run Express persistently with WebSocket support, HTTPS, and durable storage for `backend/uploads`. Set `NODE_ENV=production` and exact comma-separated `CORS_ORIGINS`. Keep FastAPI private. (Login challenges, rate limits, and call state run in one Node process.)
* **Database:** Check existing databases for duplicate feedback per request before applying the unique request index, and back up data before deploying.
* **Payments & Fees:** Real payments use cash. The stored security fee is 10% of service cost (rounded to nearest rupee). Driver total includes it; mechanic earnings use the service charge.
* **AI & Security Caveats:** Image results are tentative, audio uses waveform measurements, text uses keyword matching, and face checks estimate similarity/movement. Always retain human review for mechanic approval. Keep `.env`, service accounts, private uploads, caches, and build outputs out of source deliveries.

---

*Developed by Intsaar Amjad · Software Engineering Final Year Project*
