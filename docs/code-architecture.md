# SkillSwap Code Architecture (Phase 8)

This document summarizes the refactored frontend and backend module architecture established during Phase 8 without altering product behavior, REST endpoints, or Socket.IO event contracts.

## 1. Frontend API Architecture (`apps/web/src/services/api/`)

The monolithic `apps/web/src/services/api.ts` client was refactored into a centralized HTTP transport client and domain-focused API modules while preserving the backward-compatible `apiService` facade (`apps/web/src/services/api.ts`):

- **`client.ts`**: Single `apiRequest<T>()` and `apiDownloadBlob()` transport layer handling `credentials: 'include'`, `AbortSignal` propagation (`AbortError` handling), structured `ApiResult<T>` error normalization, `FormData` header omission, and coalesced single-flight 401 refresh (`tryRefreshToken()`).
- **`auth.api.ts`**: Registration, login, logout, session hydration (`/auth/me`), email verification, and password reset endpoints.
- **`profile.api.ts`**: Student profile, skills, learning goals, weekly availability slots/timezones/overlap, learning milestones, session outcomes, and peer feedback.
- **`social.api.ts`**: Friend requests, connections, partner discovery (`/discovery/partners`), student search (`/students`), user blocking, saved partners, skill exchanges, moderation reports, and account deletion (`/trust/account/delete`).
- **`realtime.api.ts`**: Conversations, messages, read receipts, calls, ICE server config, and notifications.
- **`learning.api.ts`**: Study sessions, reschedule proposals, `.ics` calendar export, and learning resources (including `FormData` uploads).
- **`collaboration.api.ts`**: Code workspaces, documents, revisions, study rooms, whiteboard documents/revisions, and dashboard summary.
- **`index.ts` & `../api.ts`**: Barrel export plus backward-compatible `apiService` facade (`getHealth()` included).

## 2. Frontend Feature Hooks (`apps/web/src/features/`)

- **`apps/web/src/features/dashboard/useDashboardSummary.ts`**: Extracted dashboard data fetching, request-sequence stale-response guarding (`requestCounterRef`), partial-error state, and session accept/decline actions out of `DashboardPage.tsx`.
- **`apps/web/src/services/yjsSocketProvider.ts`**: Strongly typed Yjs socket provider payloads (`CodeSyncInitPayload`, `CodeUpdatePayload`, `CodeJoinAck`, `AwarenessChangeEvent`) replacing prior `any` usages.

## 3. Backend Socket.IO Architecture (`apps/api/src/socket/`)

The 1,523-line `apps/api/src/socket/index.ts` entry file was decomposed into cohesive single-responsibility modules:

- **`state.ts`**: Shared in-memory connection tracking (`userSockets`, `socketRooms`, `typingTimers`, `roomMediaParticipants`), Socket.IO `io` instance accessor, multi-tab presence helpers, typing TTL eviction, and disconnect cleanup.
- **`auth.ts`**: `AuthenticatedSocketData`, cookie parsing (`parseCookie`), block checks (`isBlockedBetween`), verified-account enforcement (`ensureSocketVerifiedAndActive`), and Socket.IO JWT authentication middleware (`registerSocketAuthMiddleware`).
- **`handlers/chat.handler.ts`**: Room join/leave, idempotent `message:send`, and typing indicators.
- **`handlers/calls.handler.ts`**: 1:1 call initiation, accept, reject, cancel, end, and WebRTC signaling (`call:offer`, `call:answer`, `call:ice-candidate`).
- **`handlers/code.handler.ts`**: Code workspace join/leave, Yjs CRDT document sync/update broadcasting, awareness updates, and manual save checkpoints.
- **`handlers/studyRoom.handler.ts`**: Study room join/leave, WebRTC mesh media join/leave/signaling, and whiteboard init/draw/update/clear/save/restore events.
- **`index.ts`**: Server initialization, middleware registration, handler wiring, and backward-compatible re-exports.

## 4. Database Access & Type Safety Improvements

- **`apps/api/src/services/connection.service.ts` & `discovery.service.ts`**: Added `getBatchConnectionStatuses()` (3 parallel `findMany` queries) and exported `RawStudentWithProfile`, eliminating N+1 connection-status queries during partner discovery and student search.
- **`apps/api/src/services/availability.service.ts`**: Added `computeBatchAvailabilityOverlaps()` (3 batch queries) used by `discovery.service.ts` instead of `3 * N` per-candidate queries.
- **`apps/api/src/services/chat.service.ts`**: Replaced per-conversation `prisma.message.count()` loops in `getUserConversations()` with a single `prisma.message.groupBy()` aggregation.
- **`apps/api/src/services/auth.service.ts`**: Added `{ timeout: 15000 }` to the `registerStudent` interactive transaction to tolerate cold remote serverless PostgreSQL latency.
- **`apps/api/src/services/storage/reconciliation.service.ts`**: Consolidated repeated Prisma delegate access into `getDbDelegate()` and replaced untyped error/task `any` annotations with `unknown` and explicit interfaces.
