# SkillSwap Real-Time Collaboration Architecture

## 1. Architecture Overview

SkillSwap's real-time collaboration layer is built on **Socket.IO**, **WebRTC**, and **Yjs CRDT**, backed by **PostgreSQL** via **Prisma ORM**. All real-time channels share a single authenticated Socket.IO transport initialized alongside the Express HTTP server (`apps/api/src/socket/index.ts`), with server-authoritative persistence and deny-by-default authorization.

## 2. Socket.IO Authentication & Lifecycle

- **Authentication:** Socket connections authenticate via the HttpOnly `skillswap_access_token` cookie (or explicit `handshake.auth.token`), validated with `verifyAccessToken()` and checked against active `Session` records in PostgreSQL (non-test environments).
- **Origin & Email Verification:** Allowed origins are enforced via `isAllowedOrigin()`. Sensitive social and collaborative events enforce `ensureSocketVerifiedAndActive(socket)`.
- **User & Session Tracking:**
  - `userSockets: Map<userId, Set<socketId>>` supports multi-tab connections; every authenticated socket joins `user:${userId}`.
  - `sessionSockets: Map<sessionId, Set<socketId>>` enables immediate socket disconnection upon logout or password reset (`disconnectSessionSockets`, `disconnectUserSockets`).
- **Rate Limiting:** Per-socket sliding-window rate limits (`socketRateLimiter`) protect chat messages, typing indicators, WebRTC signaling, Yjs updates, and whiteboard draw steps.

## 3. Real-Time Chat Reliability & Idempotency

- **Message Lifecycle:** Optimistic client messages start in `sending` state with a client-generated UUID `clientTempId`, transition to `sent` upon server persistence confirmation (`POST /api/conversations/:id/messages` or `message:send`), or `failed` with an inline **Retry** action reusing the exact same `clientTempId`. Read receipts (`message:read`) transition own messages to `read`.
- **Idempotency & Deduplication:**
  - `chat.service.ts` coalesces concurrent in-flight retries via `inFlightMessages` (`Map<"${conversationId}:${senderId}:${clientTempId}", Promise<MessageDto>>`) and checks `prisma.message.findFirst({ where: { conversationId, senderId, clientTempId } })` before creating a row.
  - `sendMessage()` emits `message:new` via `sendToUser()` to both participants' `user:${id}` rooms (avoiding duplicate room+user delivery), and `ChatPage.tsx` deduplicates by both `id` and `clientTempId`.
- **Deterministic Ordering & Pagination:** Messages are ordered by `[{ createdAt: 'desc' }, { id: 'desc' }]` and paginated with a composite `(createdAt, id)` cursor (`before`). `ChatPage.tsx` preserves `scrollTop`/`scrollHeight` when prepending older messages and only auto-scrolls when near the bottom.
- **Reconnect Sync:** On Socket.IO `connect`, `ChatPage.tsx` rejoins the active conversation room, refreshes conversations/unread counts, and merges missed messages.

## 4. Presence & Typing Indicators

- **Multi-Tab Presence:** `userSockets` marks a user offline only when their last active socket disconnects. Presence broadcasts (`emitPresenceUpdate`) exclude blocked users via `except(blockedRooms)`.
- **Typing Indicators:** `typing:start` sets a 5-second server-side TTL timer per `(socket.id, conversationId)`. `typing:stop` is automatically emitted on `room:leave`, socket `disconnect`, timer expiration, or `sendMessage()` (`clearUserTypingInConversation`).

## 5. One-to-One Audio & Video Calling

- **Server-Authoritative State Machine (`call.service.ts`):** `ALLOWED_CALL_TRANSITIONS` enforces valid transitions (`INITIATED`/`RINGING` → `RINGING`/`ACCEPTED`/`REJECTED`/`MISSED`/`ENDED`/`FAILED`; `ACCEPTED` → `ENDED`/`FAILED`; terminal states are immutable). Only the recipient can accept, reject, or ring an incoming call.
- **WebRTC Signaling (`useWebRTC.ts`):**
  - **Polite Peer Collision Handling:** `isPolite = !isCaller` resolves simultaneous offer collisions via `setLocalDescription({ type: 'rollback' })` on the polite peer.
  - **ICE Buffering & Restart:** Remote ICE candidates arriving before `remoteDescription` are queued in `iceCandidatesQueue` and drained immediately once `setRemoteDescription` completes. Disconnected connections transition UI to `reconnecting` and invoke `pc.restartIce()` on the caller.
  - **Media Fallback:** Video calls fall back to audio-only if camera acquisition fails; `toggleVideo()` supports acquiring a camera track on demand and renegotiating.

## 6. Small-Group Study Room Calling (Bounded WebRTC Mesh)

- **Architecture & Limit:** Study Room calling uses a **bounded peer-to-peer WebRTC mesh** capped server-side at `MAX_ROOM_MEDIA_PARTICIPANTS = 4` (configurable via `MAX_ROOM_MEDIA_PARTICIPANTS`, clamped to `[2, 8]`).
- **Trade-offs:** A mesh topology requires zero dedicated SFU media infrastructure and preserves end-to-end peer transport, at the cost of $O(N-1)$ uplink streams per participant—making 4 participants the practical reliability ceiling.
- **Distinct Media-Session Membership:** Room membership (`StudyRoomParticipant`) is kept distinct from active media-session membership (`roomMediaParticipants: Map<roomId, Map<userId, RoomMediaMember>>`).
- **Mesh Signaling:** Clients join/leave via `study-room:media-join` and `study-room:media-leave`, sync mute/camera state via `study-room:media-state`, and exchange `offer`/`answer`/`ice-candidate` payloads via `study-room:signal` using deterministic initiator ordering (`currentUserId < remoteUserId`). Disconnects, room leaves, evictions, and room termination automatically clean up media membership.

## 7. STUN/TURN Configuration & Network Limitations

- **Configuration (`call.service.ts` / `env.ts`):** `GET /api/calls/ice-config` returns configured `STUN_SERVERS` (default Google STUN) and optional `TURN_SERVER`, `TURN_USERNAME`, and `TURN_CREDENTIAL`. Credentials remain server-side and are never exposed via `VITE_` variables.
- **Limitations:** Without a configured TURN relay in production, peers behind symmetric NATs or restrictive corporate/campus firewalls may fail to establish direct ICE connectivity. Browser `getUserMedia` also requires a secure context (`https://` or `localhost`).

## 8. Collaborative Code Editor Synchronization & Persistence

- **Yjs CRDT & Scoped Caching (`codeSync.service.ts`):** Active `Y.Doc` instances are keyed by `${workspaceId}:${documentId}` with `initInFlight` coalescing to prevent duplicate initial content insertion on concurrent joins. Idle clean entries are pruned when cache size exceeds 100.
- **Race-Safe Autosave:** `applyUpdate()` increments `editSeq`, marks `dirty = true`, and schedules a 3-second debounced `flushDocToDb()` with up to 3 bounded retries. `flushDocToDb()` snapshots `seqAtStart = entry.editSeq` before awaiting PostgreSQL and only clears `dirty` if `entry.editSeq === seqAtStart`, preventing concurrent edits from being silently dropped.
- **Revision Restoration & Awareness:** `restoreDocumentRevision()` updates the active `Y.Doc`, captures the Yjs delta, persists `yjsState`, and broadcasts `code:doc-update` to connected clients. `SocketIoYjsProvider.destroy()` calls `removeAwarenessStates()` before destroying awareness so remote cursors clear immediately.

## 9. Collaborative Whiteboard Synchronization & Reliability

- **Server-Authoritative State (`whiteboardSync.service.ts`):** Active boards are cached per `${roomId}:${boardId}` with `initInFlight` coalescing, bounded idle pruning, and a 2,000-element limit per board.
- **Op Deduplication & Version Gaps:** `applyDrawStep()` deduplicates retried operations via a bounded `recentOpIds` ring buffer (200 ops), increments `version` and `editSeq`, and schedules race-safe debounced autosave (`persistBoard`). `StudyRoomPage.tsx` detects version gaps (`version > boardVersionRef.current + 1`) and resyncs via `whiteboard:init`.
- **Safe Collaborative Undo/Redo:** Instead of clearing and re-uploading whole board snapshots, `StudyRoomPage.tsx` tracks per-user inverse operations (`{ undoStep, redoStep }`) so undoing or redoing only reverses the local user's own operations without overwriting other participants' drawings.
- **Authoritative Revision Restore & Cursors:** `restoreRevision()` broadcasts `whiteboard:elements-update` to all room members. `WhiteboardCanvas.tsx` throttles cursor broadcasts to 50ms, uses pointer capture for mouse/touch/pen drawing, and removes cursors on `study-room:user-left` or 5s inactivity.

## 10. Authorization & Security Boundaries

- All Phase 2 authorization policies remain strictly enforced: verified email checks, conversation participant + `UserBlock` enforcement, call participant + active-call signaling checks, `authorizeCodeWorkspaceAccess` (`VIEWER` cannot mutate Yjs state), and `authorizeStudyRoomAccess` (`VIEWER` cannot draw, erase, clear, save, or restore; removed/left/blocked users are denied and evicted).

## 11. Known Limitations

- **Single-Instance In-Memory State:** `userSockets`, `roomMediaParticipants`, `codeSyncService.activeDocs`, and `whiteboardSyncService.activeBoards` live in single-process memory; horizontal multi-node scaling would require a Redis Socket.IO adapter and shared state store (out of Phase 6 scope).
- **Group Video Scale:** Mesh WebRTC is intentionally bounded to 4 simultaneous media participants; larger rooms require an SFU.
- **TURN Relay:** Cross-network traversal behind symmetric NATs depends on deploying a TURN server via `TURN_SERVER`/`TURN_USERNAME`/`TURN_CREDENTIAL`.
