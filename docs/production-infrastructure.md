# SkillSwap Production Infrastructure & Hardening (Phase 11)

## 1. Environment & Secret Validation (`apps/api/src/config/env.ts`)

`validateEnvConfig()` enforces strict startup checks when `NODE_ENV=production`:
- **Secret Strength & Anti-Placeholder**: `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `COOKIE_SECRET` must each be at least 32 characters and must not contain known dev/placeholder patterns (`skillswap_dev`, `local_docker`, `replace_in_production`, `change_me`, `placeholder`, `ci_test_`).
- **Distinct Secrets**: `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `COOKIE_SECRET` must all be distinct values.
- **Origin Enforcement**: `WEB_ORIGIN` and `APP_BASE_URL` must use `https://` and cannot reference `localhost` or `127.0.0.1` in production unless `ALLOW_LOCAL_HTTP_PRODUCTION=true` is explicitly set for local container smoke testing.
- **Storage & Email**: Selecting `STORAGE_PROVIDER=r2` requires all four `R2_*` credentials; selecting `resend` or `smtp` requires matching email credentials.

## 2. Docker & Reverse Proxy Hardening

- **`Dockerfile.api`**: Multi-stage Node 20 Alpine build creating `/app/uploads` owned by non-root `node:node`, setting `LOCAL_UPLOADS_DIR=/app/uploads`, running under `USER node` with `dumb-init`, and checking `GET /api/health/ready`.
- **`docker-compose.yml`**:
  - Removed all hardcoded fallback secrets (requires `.env` / environment secrets via `:?`).
  - Added a dedicated one-shot `migrate` service (`npx prisma migrate deploy`) that completes before `api` starts (`service_completed_successfully`), preventing multi-replica migration races.
  - Added `uploads_data:/app/uploads` persistent named volume for local storage mode.
  - Restricted `postgres` (`5432`) and `api` (`5000`) to internal Docker network `expose` (only `web` Nginx publishes `80:80`).
- **`nginx.conf`**: Proxies `/api/` and `/socket.io/` (`Upgrade` / `Connection "upgrade"`, `proxy_read_timeout 86400`), enforces SPA fallback, disables caching on `/sw.js` and `/manifest.json`, and sets `X-Frame-Options`, `X-Content-Type-Options`, `X-XSS-Protection`, and `Referrer-Policy`.

## 3. Health & Readiness Endpoints

- **`GET /api/health/live`**: Process liveness probe returning HTTP `200` regardless of transient database reachability.
- **`GET /api/health` & `GET /api/health/ready`**: Readiness probe returning HTTP `200` when PostgreSQL is connected and HTTP `503` (`SERVICE_UNAVAILABLE`) when PostgreSQL is disconnected.

## 4. Verification Status

- Health/readiness and production environment validation are covered by automated Vitest tests (`health.test.ts`, `production_security_audit.test.ts`).
- **Docker Runtime Verification**: **BLOCKED** locally because the `docker` CLI is not installed on this Windows host; run `docker compose build && docker compose up -d` on a Docker-enabled host to verify live container startup.
