# SkillSwap Performance Report (Phase 11)

## 1. Benchmark Environment & Caveat

- **API Process**: Compiled `apps/api/dist/server.js` running locally on `http://localhost:5058`
- **Database**: Remote Neon PostgreSQL (`ep-calm-cell-b4jznuer-pooler.c-6.us-east-2.aws.neon.tech`) over WAN (~800–1,500 ms RTT per SQL round-trip)
- **Sample Size**: 5 sequential requests per endpoint (`cold` = first request, `median`, `p95`, `errors`) using a synthetic verified student account (cleaned up after benchmark).

> **Environment Note**: Absolute millisecond latencies reflect remote WAN round-trip latency to Neon `us-east-2` rather than co-located production hosting.

## 2. Backend Endpoint Latency Comparison

- **API Startup Time**: `2,647.2 ms` to `/api/health/live`

| Endpoint | Phase 8/9 Baseline | Phase 11 Cold | Phase 11 Median | Phase 11 p95 | Errors |
|---|---:|---:|---:|---:|---:|
| `GET /api/health/live` | N/A | 7.3 ms | 8.2 ms | 13.0 ms | 0/5 |
| `GET /api/health/ready` | N/A | 321.2 ms | 373.8 ms | 753.4 ms | 0/5 |
| `GET /api/dashboard/summary` | 7,164.9 ms | 2,111.8 ms | 2,661.5 ms | 4,874.4 ms | 0/5 |
| `GET /api/discovery/partners?limit=10` | 13,427.9 ms | 6,872.8 ms | 7,830.5 ms | 12,650.6 ms | 0/5 |
| `GET /api/sessions` | 5,310.7 ms | 923.2 ms | 1,004.7 ms | 1,438.9 ms | 0/5 |
| `GET /api/conversations` | 5,116.3 ms | 1,269.1 ms | 1,536.3 ms | 1,940.1 ms | 0/5 |

## 3. Verified Query & Frontend Optimizations

- **Discovery Batching**: `getBatchConnectionStatuses()` (3 parallel `findMany` queries) and `computeBatchAvailabilityOverlaps()` (3 batch queries) prevent `N+1` candidate loops in `discovery.service.ts`.
- **Dashboard & Chat**: `dashboard.service.ts` executes 12 independent queries in parallel (`Promise.all`) plus 1 batched unread lookup; `chat.service.ts` uses `prisma.message.groupBy()`.
- **Frontend Code Splitting**: All 13 authenticated pages use `React.lazy()` in `apps/web/src/routes/index.tsx`. Core initial JS is `461.52 kB` (`133.19 kB` gzip across `index`, `vendor-react`, `vendor-icons`, `vendor-misc`), while `vendor-editor` (`2,852.64 kB` / `745.60 kB` gzip) is lazy-loaded only on `/code/:id` and `/workspace`.
- **Service Worker (`apps/web/public/sw.js`)**: Bypasses `/api/`, `/socket.io/`, and non-`GET` requests so private authenticated responses are never cached.

## 4. Production Deployment Recommendations

- **Region Co-Location**: Deploy the Node.js API container in the same cloud region as PostgreSQL (`us-east-2` for Neon) to eliminate WAN RTT overhead and achieve sub-800 ms p95 authenticated reads.
- **Connection Pooling**: Use Neon pooler / PgBouncer with bounded Prisma `connection_limit` per API replica.
- **WebRTC Scaling**: Study-room mesh calling is bounded at `maxParticipants = 4`; larger rooms require an SFU in a future phase.
