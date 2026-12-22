# PeerLume Performance Report (Phase 8)

All measurements below were collected directly from the local repository, Vite production builds, ESLint JSON reports, and an isolated local API instance (`localhost:5057`) connected to the configured remote Neon PostgreSQL database (`us-east-2`).

## 1. ESLint Warning & Type-Safety Reduction

| Metric | Baseline (`docs/phase-8-baseline.md`) | Post-Phase 8 | Change |
|---|---:|---:|---:|
| ESLint Errors | 0 | 0 | 0 |
| Total ESLint Warnings | 857 | 684 | -173 (-20.2%) |
| Production Source Warnings (`apps/api/src`, `apps/web/src`) | 227 | 54 | -173 (-76.2%) |
| Test File Warnings | 630 | 630 | 0 |
| `@typescript-eslint/no-explicit-any` | 840 | 670 | -170 (-20.2%) |
| `@typescript-eslint/no-unused-vars` | 17 | 14 | -3 (-17.6%) |

## 2. Database Query Optimizations

1. **Partner Discovery Connection Status Batching (`connection.service.ts`, `discovery.service.ts`)**:
   - **Before**: `getRecommendedPartners()` and `searchStudents()` called `getConnectionStatusBetween()` inside the candidate loop, issuing 4 sequential queries (`userBlock.findFirst`, `friendship.findUnique`, and 2 `friendRequest.findUnique` calls) per candidate (up to ~400 sequential queries on a 100-candidate scan). Against remote Neon PostgreSQL, `GET /api/discovery/partners?limit=10` exceeded the 30,000 ms request timeout.
   - **After**: Replaced with `getBatchConnectionStatuses()` executing 3 parallel `findMany` queries (`userBlock.findMany`, `friendship.findMany`, `friendRequest.findMany`) for all candidates at once.
2. **Partner Discovery Availability Batching (`availability.service.ts`, `discovery.service.ts`)**:
   - **Before**: `computeAvailabilityOverlap()` ran 3 queries per candidate (`3 * N`).
   - **After**: `computeBatchAvailabilityOverlaps()` fetches `userPreference.findMany`, `availabilitySlot.findMany`, and `learningSession.findMany` in 3 batch queries (`O(1)` DB round-trips).
3. **Conversation Unread Counts (`chat.service.ts`)**:
   - **Before**: `getUserConversations()` executed one `prisma.message.count()` query per conversation (`N` queries).
   - **After**: Replaced with a single `prisma.message.groupBy({ by: ['conversationId'], _count: { _all: true } })` aggregation.
4. **Registration Transaction Timeout (`auth.service.ts`)**:
   - Added `{ timeout: 15000 }` to `registerStudent` `prisma.$transaction()` to prevent 5,000 ms default timeout failures under cold remote Neon PostgreSQL round-trip spikes.

## 3. Measured Endpoint Latencies (Local API -> Remote Neon PostgreSQL)

Measured via `phase8_verify.mjs` against `apps/api/dist/server.js` on `http://localhost:5057` connected to remote Neon PostgreSQL (`ep-calm-cell-b4jznuer-pooler.c-6.us-east-2.aws.neon.tech`):

| Endpoint | Status | Measured Duration |
|---|---:|---:|
| `GET /api/dashboard/summary` | 200 | 7,164.9 ms |
| `GET /api/discovery/partners?limit=10` | 200 | 13,427.9 ms (previously >30,000 ms timeout) |
| `GET /api/sessions` | 200 | 5,310.7 ms |
| `GET /api/conversations` | 200 | 5,116.3 ms |

> Note: Absolute millisecond values reflect WAN round-trip latency (~800–1,500 ms per SQL round-trip) from the local development machine to Neon `us-east-2` rather than co-located production hosting.

## 4. Production Frontend Bundle (`npm run build`)

Measured from `vite build` (`apps/web/dist/assets`):

- **Entry CSS**: `index-D2QOR-rE.css` — `66.70 kB` (`10.88 kB` gzip)
- **Core App & Vendor Chunks (Initial Load)**:
  - `index-CmS-fvUc.js`: `144.49 kB` (`34.72 kB` gzip)
  - `vendor-react-B8ETl-f2.js`: `233.81 kB` (`76.54 kB` gzip)
  - `vendor-icons-C4sxvMop.js`: `45.81 kB` (`9.28 kB` gzip)
  - `vendor-misc-BR9yrA_H.js`: `36.58 kB` (`12.32 kB` gzip)
  - **Total Core JS**: `460.69 kB` (`132.86 kB` gzip)
- **Lazy-Loaded Collaboration Chunks**:
  - `vendor-editor-6lTdbHOR.js` (Monaco + Yjs): `2,852.64 kB` (`745.60 kB` gzip) — loaded only on `/code/:id` and `/workspace`
  - `vendor-editor-BvhSdV6E.css`: `99.50 kB` (`14.39 kB` gzip)
  - `StudyRoomPage-LD-R2JtO.js`: `50.76 kB` (`13.97 kB` gzip)
  - `CodeEditorPage-Cltqi2nd.js`: `34.49 kB` (`9.22 kB` gzip)
  - `DashboardPage-Dl2ti5HW.js`: `21.80 kB` (`5.31 kB` gzip)
- **Service Worker (`apps/web/public/sw.js`)**: Verified to bypass `/api/`, `/socket.io/`, and non-`GET` requests so authenticated API data is never cached.
