# RoadRescue AI Backend API

Base path: `/api`. Requests and responses use JSON unless noted. Protected routes
require `Authorization: Bearer <backend-session-jwt>`. Firebase ID tokens are
accepted for phone registration, two-factor login and password recovery.

The backend uses public string identifiers (`id`, such as `SR-...`), not
MongoDB ObjectIds, in its route contract. Resource IDs must be 1-128
alphanumeric, underscore, or hyphen characters. MongoDB `_id` values are
internal and should not be sent as resource ownership proof.

## Authentication

| Method and path | Auth / roles | Request fields | Success | Important errors |
|---|---|---|---|---|
| `POST /auth/register` | Public | None; legacy route disabled | None | `410` phone-verified signup required |
| `POST /auth/email/send` | Public | `email`, `purpose` (signup, login or recovery), recent Firebase `idToken` for signup | `emailChallengeId`, `expiresIn`, `resendAfter` | 401 invalid phone token, 429 cooldown, 503 email unavailable |
| `POST /auth/email/verify` | Public | `email`, `purpose` (login or recovery), `emailCode` as six digits, `emailChallengeId`, `newPassword` for recovery | Session, required phone challenge or recovery confirmation | 401 wrong, expired or reused code |
| `POST /auth/firebase-register` | Public + recent Firebase phone ID token | `idToken`, `emailChallengeId`, `emailCode`, `fullName` (1-120 chars), `email`, `password` (6+ chars, max 72 UTF-8 bytes), `role` (`DRIVER` or `MECHANIC`) | `201` new account or `200` verified account link; `{token,user}` | `400` invalid input, `401` invalid token, `503` Firebase Admin unavailable, `409` account conflict |
| `POST /auth/login` | Public | `email`, `password` | `200` `{token,user}` or a five-minute, single-use phone challenge with requiresPhoneVerification, phone and challengeId | `400` missing fields, `403` inactive account, `400` invalid credentials |
| POST /auth/login/verify-phone | Public | challengeId and fresh Firebase phone idToken | 200 with token and user | 401 on expired, reused or mismatched challenge |
| `POST /auth/forgot-password` | Public | None; legacy route disabled | None | `410` phone-verified recovery required |
| `POST /auth/firebase-recover-password` | Public + recent Firebase phone ID token | `idToken`, `newPassword` (6+ chars, max 72 UTF-8 bytes) | `200` generic recovery result whether or not an eligible account matched | `400` invalid password, `401` invalid token, `503` Firebase unavailable |
| `POST /auth/upload-docs` | JWT; Mechanic | `multipart/form-data`: `cnicFront`, `cnicBack`, `license`, `utilityBill`, exactly five `workshopPics`, and `policeCert`; each file max 10 MiB | `200` `{documents,user}`; files are stored privately | `400` invalid/missing files, `403` wrong role, `413` file too large |
| `GET /auth/me` | JWT; any active role | None | `200` `{user}` | `401` invalid session, `404` account unavailable |
| `DELETE /auth/me` | JWT; Driver or Mechanic | `currentPassword` | `200` self-service account deactivation & session revocation | `400` wrong password, `403` admin |
| `POST /auth/logout` | JWT; any active role | None | `200` revokes active JWT session via `tokenVersion` | `401` invalid session |
| `PATCH /auth/change-password` | JWT; any active role | `currentPassword`, `newPassword` (6+ chars, max 72 UTF-8 bytes) | `200` password changed & prior JWTs revoked | `400` invalid/current password, `401` invalid session |

New driver and mechanic registration requires both phone and email proof. A signup code is consumed by `firebase-register`. Codes expire in five minutes, with five attempts per challenge and a 60-second resend delay. Verified, active, non-admin accounts can sign in by email code. Two-factor accounts still need phone confirmation for login and use phone recovery. An ineligible email request can return a challenge without sending a message.

## Service requests

Approved mechanics use `PATCH /requests/dispatch` with `latitude`, `longitude`, `radiusKm` (0 exclusive to 200 inclusive) and boolean `autoAccept`. The position lasts 15 minutes for matching. Send only `{"autoAccept":false}` to clear the position. An auto-accept setting applies to one matching job. Use `PATCH /requests/:id/decline` to skip a pending job for that mechanic only and `PATCH /requests/:id/arrival` to report arrival on an assigned accepted job.


| Method and path | Auth / roles | Request fields | Success | Important errors |
|---|---|---|---|---|
| `POST /requests` | JWT; Driver | `serviceType` (1-100 chars), `location` (address up to 500 characters, valid numeric latitude and longitude, or both), optional `vehicleDetails` (string/object), `notes` (max 1000 chars) | `201` `{request}` in `PENDING` | `400` invalid fields, `403` wrong role |
| `GET /requests/driver` | JWT; any active role; returns caller's requests | None | `200` `{requests}` | `401` invalid session |
| `GET /requests/mechanic` | JWT; approved active Mechanic | None | `200` `{requests}` assigned to caller | `403` not an approved mechanic |
| `GET /requests/pending` | JWT; approved active Mechanic | None | `200` `{requests}` pending, matched to configured services and sorted by distance when lat and lng are supplied | `403` not an approved mechanic |
| `GET /requests?status=PENDING` | JWT; approved active Mechanic | Optional `status`, only `PENDING` | `200` `{requests}` unassigned pending requests | `400` unsupported status, `403` not an approved mechanic |
| `GET /requests/:id` | JWT, participant or Admin. Approved mechanics can preview unassigned pending jobs without driver phone details | String request ID | `200` `{request}` | `400` malformed ID, `404` missing or unauthorized |
| `PATCH /requests/:id/status` | JWT; Driver for cancellation, approved active Mechanic for other transitions | `status`: `ACCEPTED`, `IN_PROGRESS`, `COMPLETED`, or `CANCELLED`; positive `cost` for repairs, optional nonnegative `distanceCharge` and `repairSummary` up to 1000 characters when completing | `200` `{request}` | `400` invalid status/cost, `403` role/approval restriction, `404` missing request, `409` stale or invalid transition |
| `PATCH /requests/:id/location` | JWT; assigned Mechanic on an accepted or in-progress request | `latitude`, `longitude` (finite numbers within geographic bounds) | `200` `{request}`; broadcasts `mechanic:location` to the request room | `400` invalid coordinates, `403` wrong role/assignment, `404` missing request, `409` request is not active |

Allowed transitions are `PENDING -> ACCEPTED -> IN_PROGRESS -> COMPLETED`.
The requesting Driver may cancel a `PENDING` or `ACCEPTED` request. Assignment
uses a conditional update so two Mechanics cannot accept the same pending job.

## Feedback and chat

| Method and path | Auth / roles | Request fields | Success | Important errors |
|---|---|---|---|---|
| `POST /feedback` | JWT; Driver | `requestId`, assigned `mechanicId`, integer `rating` 1-5; optional `comment` up to 2000 chars | `201` `{feedback}` | `400` invalid/incomplete review or non-completed request, `403` wrong role, `404` request not owned |
| `GET /feedback/mechanic/:mechanicId` | JWT; active role | Mechanic string ID | `200` `{feedback,stats}` | `400` malformed ID |
| `GET /feedback/request/:requestId` | JWT; request participant or Admin | Request string ID | `200` `{feedback,hasReviewed}` | `400` malformed ID, `404` missing or unauthorized |
| `POST /chat` | JWT; request participant | `requestId`, non-empty `text` up to 2000 chars | `201` `{chatMessage}` | `400` invalid fields, `404` unavailable chat |
| `GET /chat/:requestId` | JWT; request participant | Request string ID | `200` `{messages}` | `400` malformed ID, `404` missing or unauthorized |
| `PATCH /chat/:requestId/read` | JWT; request participant | Optional `messageIds` array with up to 100 displayed IDs | `200` messages marked read | `400` malformed ID, `404` missing or unauthorized |

Messages trigger `chat:message`. Only a participant can mark the other participant’s messages read. A change triggers `chat:read` with `requestId` for the sender.

Chat messages use REST and MongoDB persistence. Voice calls use authenticated
Socket.IO signaling and relay short audio chunks between the two participants
of an assigned service request. The client connects with
`auth: { token: "<backend-session-jwt>" }`; each authenticated connection
automatically joins `user_<userId>`. Emit `request:join` with `{requestId}` to
join `request_<requestId>` after the server checks request membership.

| Event | Direction | Payload / behavior |
|---|---|---|
| `call:initiate` | client → server | `{requestId, targetUserId}`; request participants only |
| `call:incoming` | server → recipient | `{requestId, callerId, callerName, peerName}` |
| `call:ringing` | server → caller | `{requestId, peerId, peerName}` |
| `call:accept` | client → server | `{requestId}` from the invited recipient |
| `call:accepted` | server → both | `{requestId, peerId}` |
| `call:reject` | client → server | `{requestId}` from the invited recipient |
| `call:rejected`, `call:timeout` | server → caller | Call declined or unanswered |
| `call:end` | client → server | `{requestId}` from either participant |
| `call:ended` | server → both | Call ended or disconnected |
| `call:audio-chunk` | both directions | `{requestId, base64, extension}`; connected call only |

Call audio chunks are size-limited and only relayed to the authenticated peer.
Call state currently lives in the backend process; use a shared Socket.IO
adapter and shared call-state store before running multiple backend instances.

## AI and biometric verification

| Method and path | Auth / roles | Request fields | Success | Important errors |
|---|---|---|---|---|
| POST /ai/diagnose | JWT | Multipart mode (image or sound), symptoms, optional image or audio up to 10 MiB | 200 with diagnosis and modelEngine | 400 for invalid or inconclusive input, 503 for service failure |
| POST /ai/verify-face | Driver JWT | Multipart front, right and left scans | 200 with verified and livenessScore | 400 for missing scans, 503 for service failure |
| `POST /ai/verify-mechanic-biometric` | JWT; Mechanic | `multipart/form-data`: `front`, `right`, and `left` live face images; the backend compares these with the mechanic's stored `cnicFront` | `200` `{isMatch,matchScore,livenessVerified,livenessScore,anglesVerified,message,user}`; persists match result on the mechanic | `400` missing angles, `403` wrong role, `409` CNIC unavailable, `502/503` biometric service unavailable |

The AI service uses CPU OpenCV YuNet and quantized SFace ONNX models. `matchScore`
is normalized cosine similarity, not a calibrated probability. The Admin
mechanic list includes the stored match status and score for review.

## Notifications and profiles

Use `GET /profile/contacts`, `POST /profile/contacts` with `name`, `phone` and optional `relation`, or `DELETE /profile/contacts/:id`. Up to 20 distinct phone numbers are stored per user. SMS is composed on the user's device.

Mechanics can `GET`, `PATCH` or `DELETE` their own `/profile/bank`. Submit `bankName`, `holder` and `iban`. Responses contain `bank` with `bankName`, `holder` and `lastFour`, or null. Account data is encrypted with the server's separate `BANK_DETAILS_KEY`.


| Method and path | Auth / roles | Request fields | Success | Important errors |
|---|---|---|---|---|
| `GET /notifications` | JWT; active role | None | `200` `{notifications,unreadCount}` (up to 50) | `401` invalid session |
| `PATCH /notifications/read-all` | JWT; active role | None | `200` all caller notifications marked read | `401` invalid session |
| `PATCH /notifications/:id/read` | JWT; active role; caller owns notification | Notification string ID | `200` `{notification}` | `400` malformed ID, `404` missing or unauthorized |
| `GET /profile` | JWT; active role | None | `200` `{user,stats}` | `401` invalid session, `404` account unavailable |
| `PATCH /profile` | JWT; active role | Optional `fullName`, `city`, `workshopName`, `experience`, `specialization`, `cnicNumber`, `servicesOffered`, `privacySettings` | `200` `{user}` | `400` invalid fields, `409` unverified phone change |
| `POST /profile/avatar` | JWT; active role | `multipart/form-data`: `avatar` (JPEG/PNG/WebP, max 5 MiB) | `200` `{profileImage,user}` | `400` invalid file signature |
| `GET /profile/avatar/:userId` | Public | User string ID | `200` avatar image file | `400` malformed ID, `404` missing avatar |
| `GET /profile/vehicles` | JWT; active role | None | `200` `{vehicles}` | `404` account unavailable |
| `POST /profile/vehicles` | JWT; active role | `make`, `model`, `plateNumber`; optional year, color, vehicleType, fuel (Petrol, Diesel, Hybrid or Electric) and transmission (Automatic or Manual) | `201` `{vehicle}` | `400` invalid fields, duplicate plate, or more than 5 vehicles |
| `PATCH /profile/vehicles/:vehicleId` | JWT; active role; vehicle belongs to caller | Optional vehicle fields | `200` `{vehicle}` | `400` invalid fields/ID, `404` vehicle unavailable |
| `DELETE /profile/vehicles/:vehicleId` | JWT; active role; vehicle belongs to caller | Vehicle string ID | `200` `{vehicles}` | `400` malformed ID, `404` vehicle unavailable |
| `PATCH /profile/vehicles/:vehicleId/primary` | JWT; active role; vehicle belongs to caller | Vehicle string ID | `200` `{vehicles}` | `400` malformed ID, `404` vehicle unavailable |
| `PATCH /profile/availability` | JWT; approved active Mechanic | `isAvailable` boolean | `200` `{user}` | `400` invalid value, `403` role or approval restriction |
| `GET /earnings/:mechanicId` | JWT; that approved active Mechanic or Admin | Mechanic string ID | `200` earnings summary | `400` malformed ID, `403` unauthorized |

## Admin and support

All `/admin` routes require a JWT whose role is confirmed from the active
database account. Mechanic approval requires all ten uploads and a successful biometric match.

| Method and path | Request fields | Success | Important errors |
|---|---|---|---|
| `GET /admin/stats` | None | `200` `{stats}` | `403` non-Admin |
| `GET /admin/users` | Optional `role` (`DRIVER`, `MECHANIC`, `ADMIN`), `status` (`PENDING`, `APPROVED`, `REJECTED`), `page` (positive integer), `limit` (1-100; default 50 when pagination is requested) | `200` `{users,total}`; paged responses also include `{page,limit}` | `400` invalid filters or pagination |
| `GET /admin/users/:id/documents/:field/:index?` | Mechanic ID, field (`cnicFront`, `cnicBack`, `license`, `utilityBill`, `policeCert`, or `workshopPics`); workshop photos require zero-based index 0-4 | `200` private document file | `400` invalid field/index, `403` non-Admin, `404` missing file |
| `PATCH /admin/users/:id/verify` | `verificationStatus`: `APPROVED` or `REJECTED` | `200` `{user}` | `400` invalid status/target, `404` missing user |
| `DELETE /admin/users/:id` | None; deactivates account | `200` deactivated | `404` missing user |
| `PATCH /admin/users/:id/status` | `isActive` boolean | `200` account status updated | `400` invalid type, `404` missing user |
| `GET /admin/users/:id/requests` | User string ID | `200` `{requests}` | `400` malformed ID |
| `GET /admin/requests` | Optional `status`: `ALL`, `PENDING`, `ACTIVE`, `COMPLETED` | `200` `{requests,total}` | `400` invalid status |
| `GET /admin/payments` | None | `200` completed-job payment summary | `403` non-Admin |
| `GET /admin/feedback` | None | `200` `{feedback,total}` | `403` non-Admin |
| `POST /admin/notifications` | `userId`, `title` (max 120), `body` (max 1000); optional `type` (max 40) | `201` `{notification}` | `400` invalid fields, `404` recipient missing |
| `POST /support` | `message` (1-4000 chars), optional subject (150) and category (80) | `201` `{ticket}` | `400` invalid message |
| `GET /support/my` | None | `200` `{tickets}` for caller | `401` invalid session |
| `GET /support/all` | None | `200` `{tickets,total}` | `403` non-Admin |
| `PATCH /support/:id/status` | `status`: `OPEN`, `IN_PROGRESS`, `RESOLVED` | `200` `{ticket}` | `400` invalid status/ID, `404` missing ticket, `403` non-Admin |

## Cash settlement, Safepay testing and wallet routes

The driver reports paying cash through `PATCH /requests/:id/confirm-payment` after completion. Only the assigned mechanic can mark the bill paid with `PATCH /requests/:id/receipt`. Both return the updated request.

The test-only Safepay endpoints accept driver sessions. The server derives the
amount from the completed, unpaid job and stores the tracker privately. A
new checkout replaces the pending tracker. Verification uses the last stored
tracker and returns the same result on a repeat success. Test transactions
leave cash settlement and earnings untouched. Wallet top-ups remain disabled.

| Method and path | Auth / roles | Success | Important errors |
|---|---|---|---|
| `GET /payments/sandbox` | Driver | `200` with `available` | `403` wrong role |
| `POST /payments/sandbox/:id/checkout` | Driver who owns the job | `200` with temporary hosted test URL | `404` ineligible job, `409` already verified, `503` disabled or unavailable |
| `POST /payments/sandbox/:id/verify` | Driver who owns the job | `200` with `verified` boolean | `409` no tracker or mismatch, `503` unavailable |
| `GET /payments/wallet` | JWT; active role | `200` legacy stored balance | `404` account unavailable |
| `POST /payments/wallet/topup` | JWT; active role | None | `501` top-ups unavailable |
| `GET /payments/transactions` | JWT; active role | `200` completed jobs represented as transactions | `401` invalid session |

The wallet-balance field and read routes are legacy compatibility surfaces;
they are not evidence of payment processing or cash-settlement reconciliation.

## Error and configuration notes

- Authentication failures return `{message,code}`. Route-level errors preserve
  their established `{message}` responses for client compatibility.
- Unknown routes return `404` `{message,code}`. Malformed JSON returns `400`;
  bodies over 1 MiB return `413`. Unexpected errors return a generic `500`.
- Protected routes verify an HS256 JWT and reload the account from MongoDB;
  inactive, missing, or invalid-role accounts are rejected. The database role,
  not the role claim in the JWT, authorizes operations.
- Firebase registration/recovery requires a recent, non-revoked Firebase phone
  ID token verified by Firebase Admin. Admin credentials are server-side only.
- Mechanic verification files are not publicly served. Only Admins can read
  stored files through the authenticated document route. Local disk storage is
  not durable on ephemeral/serverless deployments; use private persistent or
  object storage before deploying there.
- `MONGODB_URI` and `JWT_SECRET` are required for startup. Configure
  `FIREBASE_PROJECT_ID` and Firebase Admin credentials for phone-auth routes.
- Set `CORS_ORIGINS` to a comma-separated list of exact frontend origins in
  production. For example, `CORS_ORIGINS=https://your-web-app.example` is a
  placeholder only; replace it with the actual web origin and do not use that
  literal value. If unset in production, browser origins receive no CORS
  permission. Requests without an `Origin` header are allowed for native
  mobile and server-to-server clients; CORS is not authentication.
- JWTs expire after 30 days. Logout, password changes, recovery and account
  deactivation invalidate earlier sessions by incrementing the account token version.
- Request history, admin users, requests, reviews and support ticket lists
  support page and limit parameters. Notifications return the latest 50.
- The driver pays the service charge plus the stored security fee. Mechanic
  earnings reflect the service charge. Reports include completed work and
  the paymentStatus field distinguishes confirmed cash payments.
