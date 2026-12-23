# SkillSwap Security & Permissions Specification

This document defines the authentication, email verification, session lifecycle, role-based access control (RBAC), and real-time communication policies enforced across SkillSwap after Phase 2 hardening.

---

## 1. Authentication Policy

- **Password Hashing:** User passwords are hashed using Argon2id (`@node-rs/argon2`). Password hashes are never returned in API responses (`formatAuthUser` explicitly projects safe fields).
- **JWT + HttpOnly Cookies:**
  - Access tokens (`skillswap_access_token`, 15-minute TTL) and refresh tokens (`skillswap_refresh_token`, 7-day TTL) are stored in `HttpOnly` cookies (`SameSite: 'none'` and `Secure: true` in production; `SameSite: 'lax'` in local development/test).
  - Browser frontend requests rely exclusively on cookie credentials (`credentials: 'include'`) and do not read or store authentication tokens in `localStorage`.
  - Bearer tokens in `Authorization: Bearer <token>` remain supported for non-cookie API clients and Socket.IO test/client handshakes where explicitly passed.
- **CSRF & Origin Enforcement (`apps/api/src/middleware/csrf.ts`):**
  - Credentialed CORS allows only configured trusted frontend origins (`CLIENT_URL` / `CORS_ALLOWED_ORIGINS`) via `isAllowedOrigin`.
  - Mutating HTTP methods (`POST`, `PUT`, `PATCH`, `DELETE`) with cookie-based auth—and mutating auth entrypoints (`/auth/login`, `/auth/register`, `/auth/refresh`) even before cookies are set—reject explicit untrusted `Origin` or `Referer` headers with `403 CSRF_FORBIDDEN`.
- **Rate Limiting & Anti-Enumeration (`apps/api/src/middleware/rateLimiter.ts`):**
  - Login attempts are throttled by `loginRateLimiter` (`skipSuccessfulRequests: true`), and verification / password-reset endpoints are throttled by `authActionLimiter`.
  - `POST /api/auth/forgot-password` and `POST /api/auth/resend-verification` return generic success responses without confirming whether an email exists.

---

## 2. Email Verification Requirements

SkillSwap enforces `requireVerifiedEmail` (`apps/api/src/middleware/auth.ts`) across social and collaborative API routers, paired with fresh database verification checks inside real-time Socket.IO handlers and `ProtectedRoute` (`requireVerified`) guards in `apps/web/src/routes/index.tsx`.

**Unverified accounts MAY:**
- Sign in (`POST /api/auth/login`), register (`POST /api/auth/register`), sign out (`POST /api/auth/logout`), and refresh tokens (`POST /api/auth/refresh`)
- View their session identity (`GET /api/auth/me`)
- View and edit their own student profile / onboarding (`POST /api/profile/me`, `GET/PATCH/PUT /api/profile/*`)
- Manage blocks (`/api/blocks`) and view their own notifications, preferences, and dashboard summary (`GET /api/dashboard/summary`, `/api/notifications`, `/api/preferences`)
- Request a new verification link (`POST /api/auth/resend-verification`), verify their email (`POST /api/auth/verify-email`), and recover their account (`POST /api/auth/forgot-password`, `POST /api/auth/reset-password`)

**Verified email (`isEmailVerified === true`) IS REQUIRED for:**
- Partner discovery and directory search (`/api/discovery`, `/api/students`, `/api/search`)
- Connection requests, saved partners, and social graph operations (`/api/connections`, `/api/saved-partners`)
- Direct conversations and messaging (`/api/conversations` and Socket.IO `room:join`, `message:send`, `typing:start`, `typing:stop`)
- Audio/video calling (`/api/calls` and Socket.IO `call:*` events)
- Study sessions (`/api/sessions`)
- Study rooms and whiteboards (`/api/study-rooms` and Socket.IO `study-room:*`, `whiteboard:*`)
- Collaborative code workspaces (`/api/code-workspaces` and Socket.IO `code:*`)
- Learning resources (`/api/resources`)

**Terminology Boundary:** Email verification confirms ownership of the user's email address only. User-facing messaging (`HeroSection`, `HowItWorksSection`, `FinalCTASection`, `PlatformHighlights`, `LoginPage`, `RegisterPage`, `DashboardPage`) explicitly avoids representing email verification as institutional/university accreditation.

---

## 3. Session Lifecycle

1. **Session Creation:** Login and registration create a persisted `RefreshSession` row (hashed refresh token + expiration). Both access and refresh JWTs embed `sessionId`.
2. **Session-Bound Access Validation:** `requireAuth`, `optionalAuth`, and Socket.IO handshakes (`io.use`) validate `payload.sessionId` against `prisma.refreshSession` to enforce immediate revocation on logout, password reset, or reuse detection. Outside `NODE_ENV=test`, access tokens without `sessionId` are rejected.
3. **Atomic Refresh Token Rotation:** `refreshAuthSession` marks the presented `RefreshSession` revoked inside `prisma.$transaction` using `updateMany({ where: { id: session.id, isRevoked: false }, data: { isRevoked: true } })`. If `count === 0` (concurrent refresh race or replay), the transaction aborts and rejects with `401 REVOKED_SESSION`. If an already-revoked token is replayed later, all active sessions for that user are revoked.
4. **Logout & Password Reset Revocation:**
   - `POST /api/auth/logout` revokes `sessionId` extracted from the refresh token and/or access token, clears cookies, and calls `disconnectSessionSockets(sessionId)`.
   - `POST /api/auth/reset-password` revokes all active `RefreshSession` records for the user and calls `disconnectUserSockets(userId)`.
5. **Frontend Expiry Handling:** `apiRequest` deduplicates concurrent `POST /api/auth/refresh` retries and dispatches `peerlume:session-expired` if refresh fails on authenticated endpoints, clearing auth state and displaying `"Your session has expired. Please sign in again."` on `/login`.

---

## 4. Study Room Permissions

Centralized in `apps/api/src/services/studyRoomAuth.service.ts` (`authorizeStudyRoomAccess`). Authorization is **deny-by-default** across REST (`studyRoom.controller.ts`, `studyRoom.service.ts`) and Socket.IO (`apps/api/src/socket/index.ts`):

- Only the room `creatorId` (`OWNER`) or an active `StudyRoomParticipant` (`leftAt === null`) with an explicit `OWNER | EDITOR | VIEWER` role is granted access.
- Removed participants, participants who have left (`leftAt !== null`), non-members, and users blocked by/blocking the creator receive `403`.
- Inactive/ended rooms (`isActive === false`) reject joins and all board/room mutations (`400 This study room is no longer available.`), while preserving read-only board/revision inspection for existing authorized members via REST.

| Operation | Owner | Editor | Viewer | Non-member / Removed / Left / Blocked |
|---|---|---|---|---|
| View authorized room & board (`GET /:roomId`, `GET /:roomId/board`, `whiteboard:init`) | Allow | Allow | Allow | Deny (`403`) |
| Join active Socket.IO room (`study-room:join`) | Allow | Allow | Allow | Deny |
| Broadcast cursors (`whiteboard:cursor`) | Allow | Allow | Allow | Deny |
| Forward room WebRTC signals (`study-room:signal`) to active non-blocked members | Allow | Allow | Allow | Deny |
| Draw, update, or delete board elements (`whiteboard:draw-step`) | Allow | Allow | Deny (`403`) | Deny |
| Clear board (`whiteboard:clear` / `clear` step) | Allow | Allow | Deny (`403`) | Deny |
| Save checkpoint (`POST /:roomId/board/save`, `whiteboard:save`) | Allow | Allow | Deny (`403`) | Deny |
| Read revision history (`GET /:roomId/board/revisions`) | Allow | Allow | Allow | Deny (`403`) |
| Restore revision (`POST /:roomId/board/revisions/:revisionId/restore`) | Allow | Allow | Deny (`403`) | Deny |
| Update room settings (`PATCH /:roomId`) | Allow | Deny (`403`) | Deny (`403`) | Deny (`403`) |
| Manage participants & roles (`POST/PATCH/DELETE /:roomId/participants`) | Allow | Deny (`403`) | Deny (`403`) | Deny (`403`) |
| End study room (`POST /:roomId/end`) | Allow | Deny (`403`) | Deny (`403`) | Deny (`403`) |

---

## 5. Whiteboard Isolation & Validation

- **Board-to-Room Binding (`apps/api/src/services/whiteboardSync.service.ts`):** When an explicit `boardId` is supplied, `getOrCreateBoard` queries `prisma.whiteboardDocument.findFirst({ where: { id: boardId, roomId } })` and rejects missing or cross-room IDs with `404`. It never creates a new board for an unknown explicit `boardId`.
- **Cache Scoping:** Active boards are cached under `${roomId}:${boardId}` (and aliased by `roomId` only for default board lookup with strict `state.roomId === roomId` verification). Room termination flushes dirty state using the room's actual default board (`undefined` lookup rather than passing `room.id`) and evicts room cache entries (`evictRoom`).
- **Payload & Rate Bounds (`apps/api/src/validations/studyRoom.validation.ts`):** Validates element tools (`select`, `pen`, `eraser`, `line`, `arrow`, `rectangle`, `circle`, `text`), finite canvas coordinates (`[-100000, 100000]`), point array length (`<= 5000`), text length (`<= 5000`), draw step serialized size (`<= 128 KB`), per-board element count (`<= 2000`), WebRTC room signal size (`<= 64 KB`), and socket event rate limits.

---

## 6. Code Workspace Permissions

Centralized in `apps/api/src/services/codeWorkspaceAuth.service.ts` (`authorizeCodeWorkspaceAccess`) and `apps/api/src/services/codeSync.service.ts`:

- **Membership & Isolation:** Every REST handler (`handleSaveDocument`, document CRUD, revisions, workspace settings) and Socket.IO event (`code:join`, `code:doc-update`, `code:awareness-update`, `code:save`) validates workspace existence, active `CodeWorkspaceParticipant` membership, mutual block status with the creator, and strict `document.workspaceId === workspaceId` ownership.
- **Composite Document Caching:** `CodeSyncService` keys in-memory `Y.Doc` entries by `${workspaceId}:${documentId}` and validates `existing.workspaceId === workspaceId` before reuse, preventing cross-workspace document leakage or mutation via shared document IDs.
- **Yjs Payload & Rate Protection (`apps/api/src/validations/codeWorkspace.validation.ts`):** Enforces byte-array ranges (`0..255`), Yjs update max `256 KB`, awareness update max `16 KB`, max document size `500,000` characters, malformed binary update catch handling (`400`), and socket rate limits. Removing a participant immediately evicts their open workspace sockets (`evictUserFromCodeWorkspace`).

| Operation | Owner | Editor | Viewer | Non-member / Blocked |
|---|---|---|---|---|
| View workspace & load document (`GET /:workspaceId`, `code:join`) | Allow | Allow | Allow | Deny |
| View revision history (`GET .../revisions`) | Allow | Allow | Allow | Deny (`403`) |
| Broadcast awareness (`code:awareness-update`) | Allow | Allow | Allow | Deny |
| Edit code / send Yjs updates (`code:doc-update`) | Allow | Allow | Deny (`403`) | Deny |
| Create / rename / change language / delete document | Allow | Allow | Deny (`403`) | Deny (`403`) |
| Save code checkpoint (`POST .../save`, `code:save`) | Allow | Allow | Deny (`403`) | Deny |
| Restore code revision (`POST .../restore`) | Allow | Allow | Deny (`403`) | Deny (`403`) |
| Update/delete workspace & manage participants/roles | Allow | Deny (`403`) | Deny (`403`) | Deny (`403`) |

---

## 7. Resource Sharing Permissions

Enforced consistently across `apps/api/src/services/resource.service.ts`, `resource.controller.ts`, `dashboard.service.ts`, and `search.service.ts`:

- **Session Participation Rule:** Attaching, listing, viewing, or downloading session-linked resources requires the caller to be either `session.organizerId` or a `SessionParticipant` with `status === 'ACCEPTED'`. `PENDING`, `DECLINED`, or `CANCELLED` participants are denied (`403`) across REST routes, search results, and dashboard summaries.
- **Privacy & Ownership:**
  - Resources with `isPrivate === true` are strictly accessible only to `creatorId`, even if attached to a session or target user, and are excluded from other users' resource listings, search results, and dashboard summaries.
  - Only `creatorId` may modify (`PATCH /api/resources/:resourceId`) or delete (`DELETE /api/resources/:resourceId`) a resource.
  - Block relationships (`userBlock`) prevent direct sharing (`targetUserId`), session sharing with blocked organizers/creators, resource retrieval, downloads, and search visibility.
- **File Upload & Download Safety (`apps/api/src/services/storage.service.ts`, `local.provider.ts`, `validator.ts`):**
  - Enforces 15 MB max file size, MIME + extension allowlist, magic-byte / executable-signature inspection, UUID storage keys, path-traversal blocking in `LocalStorageProvider`, `X-Content-Type-Options: nosniff` + sanitized `Content-Disposition` headers on streamed downloads, and 300-second presigned URLs when R2 cloud storage is active.

---

## 8. Chat and WebRTC Signaling Authorization

- **Conversation Access:** Both REST and Socket.IO (`room:join`, `message:send`, `typing:start`, `typing:stop`) verify verified-email status, active session status, strict conversation participation (`user1Id` or `user2Id`), mutual block exclusion, Zod content/metadata limits (message `<= 5000` chars, metadata `<= 16 KB`), and rate limits.
- **Direct Call Signaling:** `call:invite`, `call:accept`, `call:reject`, `call:end`, `call:offer`, `call:answer`, and `call:ice-candidate` enforce verified email, active session status, Zod payload/size validation (`<= 64 KB`), and rate limits. For `call:offer`, `call:answer`, and `call:ice-candidate`, the backend validates that the `CallSession` is active (not `ENDED`/`REJECTED`/`MISSED`/`FAILED`), that sender and `receiverId` are the exact two distinct participants of that `CallSession`, and that no user block exists.

---

## 9. Known Security Assumptions and Limitations

- **Group Calling:** Multi-party room call orchestration remains deferred to Phase 6; Phase 2 secures 1:1 call signaling and `study-room:signal` participant validation.
- **Institutional Identity:** SkillSwap verifies user email ownership via tokenized email links, not `.edu` / university SSO identity claims.
- **Ephemeral vs. Persistent Storage in Dev/Test:** Unit and integration tests validate R2 provider interactions with mocked S3 clients and exercise local filesystem validation (`LocalStorageProvider`); live Cloudflare R2 integration requires R2 environment credentials (`tests/storage_r2_phase2_1.test.ts` remains skipped in CI/local environments without R2 credentials).
- **Rate Limiter Storage:** HTTP and Socket.IO rate limiters are process-local in-memory structures (`MemoryStore` / `SocketRateLimiter`), which assume a single Node.js instance unless paired with a shared Redis adapter in multi-instance deployments.
- **Browser E2E & PostgreSQL Integration:** Local Vitest suites validate backend services, Supertest HTTP routes, and Socket.IO client-server events against mocked Prisma delegates because neither Chrome remote debugging nor a local PostgreSQL service was active in this environment.
