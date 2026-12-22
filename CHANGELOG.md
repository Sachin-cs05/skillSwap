# Changelog

All notable changes to **PeerLume** are documented in this file.

## [1.0.0-rc.2] - 2026-12-22

### Added
- Consolidated clean Prisma baseline migration (`prisma/migrations/20261222_000000_peerlume_baseline/migration.sql`) and CI `prisma migrate deploy` idempotency verification in `.github/workflows/ci.yml`.
- Separate `/api/health/live` (liveness) and `/api/health/ready` (readiness returning HTTP `503` when PostgreSQL is disconnected) endpoints.
- Strict production environment guard validation (`validateEnvConfig` in `apps/api/src/config/env.ts`) rejecting placeholder secrets, reused JWT/cookie secrets, and insecure `http://`/`localhost` origins unless `ALLOW_LOCAL_HTTP_PRODUCTION=true`.
- Persistent `uploads_data:/app/uploads` volume, non-root `/app/uploads` ownership, and dedicated one-shot `migrate` service in `Dockerfile.api` and `docker-compose.yml`.
- `apps/api/vitest.config.ts` (`testTimeout: 15000`) and regression tests for health/readiness, production env validation, and dashboard states.

### Changed
- Aligned version `1.0.0-rc.2` across root `package.json`, `@skillswap/shared`, `@skillswap/api`, `@skillswap/web`, `package-lock.json`, and `APP_VERSION`.
- Modularized frontend API client (`apps/web/src/services/api/*`) and Socket.IO handlers (`apps/api/src/socket/*`).
- Eliminated N+1 discovery/availability/unread queries via `getBatchConnectionStatuses()`, `computeBatchAvailabilityOverlaps()`, and `groupBy` aggregations.

### Security
- Applied non-breaking `npm audit fix` patches for `ws`, `engine.io`, `engine.io-client`, `socket.io-adapter`, `react-router`, `react-router-dom`, `semver`, `vite`, and `cross-spawn` (reducing `--omit=dev` advisories from 14 to 7, with 0 critical).
