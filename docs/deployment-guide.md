# SkillSwap Deployment Guide

## 1. Supported Deployment Architecture

SkillSwap runs as three coordinated services (configured in `docker-compose.yml`):

1. **PostgreSQL 14+ (`postgres:16-alpine`)**: Primary relational database via Prisma ORM.
2. **Backend API (`Dockerfile.api`, Node.js 20 Alpine)**: Express REST API, Socket.IO real-time server, Yjs/Whiteboard sync, and background reminder/storage reconciliation workers on port `5000` (non-root `USER node`, `dumb-init`).
3. **Frontend Web (`Dockerfile.web`, Nginx Alpine)**: Built Vite static SPA served via `nginx.conf`, proxying `/api/` and `/socket.io/` (WebSocket upgrade) to the API service on port `80`.

## 2. Environment Requirements

Configure all secrets via environment variables or a secret manager (never commit `.env` or embed secrets in container images):

- **Core**: `NODE_ENV=production`, `PORT=5000`, `DATABASE_URL`
- **Auth & Cookies**: `JWT_ACCESS_SECRET` (32+ chars), `JWT_REFRESH_SECRET` (32+ chars), `COOKIE_SECRET` (32+ chars)
- **Origins**: `WEB_ORIGIN` (HTTPS frontend origin), `APP_BASE_URL`
- **Email**: `EMAIL_PROVIDER` (`resend` or `smtp`), `EMAIL_FROM`, plus `RESEND_API_KEY` or `SMTP_*`
- **Object Storage**: `STORAGE_PROVIDER=r2`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`
- **WebRTC**: `STUN_SERVERS` and production `TURN_SERVER`, `TURN_USERNAME`, `TURN_CREDENTIAL` for cross-NAT calling
- **Workers**: `STORAGE_RECONCILIATION_ENABLED=true`, `STORAGE_RECONCILIATION_INTERVAL_MS=60000`

## 3. Clean Installation & Build Procedure

```bash
# 1. Clean dependency install (Node.js >= 20)
npm ci

# 2. Validate Prisma schema, generate client, typecheck, test, and build
npm run prisma:validate
npm run prisma:generate
npm run typecheck
npm test
npm run build
```

## 4. Database Provisioning & Migration Reconciliation

- **Schema Parity Verified**: `npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code` returned `No difference detected.` (exit code `0`) against the configured PostgreSQL schema.
- **Historical Migration Limitation**: Early `prisma/migrations/20261023_init_phase*` folders were generated as cumulative snapshots containing duplicate `CREATE TYPE "PreferredLearningMode"` statements, so running `npx prisma migrate deploy` from scratch on a brand-new empty database fails on `20261023_init_phase3_connections_and_matching`.
- **Fresh Database Provisioning**: Use `npx prisma db push` (as verified in `.github/workflows/ci.yml`), or squash the historical `20261023_*` migrations into a single baseline migration before using `npx prisma migrate deploy` on empty databases.
- **Upgrading an Existing `db push` Database**: Verify parity with `npx prisma migrate status` and `npx prisma migrate diff` before baselining (`prisma migrate resolve --applied`) and applying incremental migrations (`20261106_add_storage_reconciliation`, `20261222_phase7_advanced_features`).

## 5. Docker, Reverse Proxy & WebRTC Requirements

- `Dockerfile.api` builds `@skillswap/shared`, generates Prisma Client, compiles `@skillswap/api`, and runs as non-root `USER node` with `HEALTHCHECK` on `http://localhost:5000/api/health`.
- `Dockerfile.web` builds `@skillswap/web` and serves static assets via `nginx.conf`, which sets security headers (`X-Frame-Options`, `X-Content-Type-Options`, `X-XSS-Protection`, `Referrer-Policy`), disables caching on `/sw.js` and `/manifest.json`, and proxies `/api/` and `/socket.io/` (`proxy_read_timeout 86400`).
- **Docker Verification Note**: Local `docker` CLI was unavailable on the Windows verification host, so container build/runtime execution must be verified on a Docker-enabled CI/staging host (`docker compose build && docker compose up -d`).
- **TLS & TURN**: Production requires HTTPS termination at the load balancer/reverse proxy for `Secure` cookies and browser media permissions, plus an authenticated `TURN_SERVER` for cross-NAT WebRTC calls.

## 6. Health Checks, Backup & Rollback

- **Health Check**: `GET /api/health` returns `200` when the API and PostgreSQL connectivity check succeed.
- **Graceful Shutdown**: `SIGTERM`/`SIGINT` stops background schedulers, flushes active Yjs code documents and whiteboard state (`codeSyncService.flushAll()`, `whiteboardSyncService.flushAll()`), closes HTTP/Socket.IO, and disconnects Prisma within a 10s bounded timeout.
- **Backups & Rollback**: Enable automated daily PostgreSQL snapshots/PITR and Cloudflare R2 bucket versioning before production launch. Roll back by re-deploying the previous container tags and restoring pre-migration snapshots if needed.
