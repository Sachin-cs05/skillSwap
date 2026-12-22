# PeerLume Release Checklist (`1.0.0-rc.1`)

## Gate 1 — Dependency Security
- [x] `npm audit --omit=dev` investigated across all 14 initial findings
- [x] Compatible non-breaking patches applied (`ws`, `engine.io`, `engine.io-client`, `socket.io-adapter`, `react-router`, `react-router-dom`, `semver`, `vite`, `cross-spawn`) — `--omit=dev` reduced from 14 to 7 (0 critical, 0 moderate)
- [x] Remaining 7 semver-major/CLI-only findings (`zod`, `dompurify`/`monaco-editor`, `prisma`/`@prisma/config`) analyzed and documented in `docs/final-dependency-audit.md`

## Gate 2 — Database
- [x] `npm run prisma:validate` passes
- [x] `npm run prisma:generate` succeeds (`v6.19.3`)
- [x] Live schema parity verified (`prisma migrate diff` → `No difference detected.`)
- [ ] Clean replay of `prisma/migrations` from scratch via `prisma migrate deploy` (blocked by duplicate `CREATE TYPE` in historical `20261023_init_phase*` snapshots; fresh setups must use `prisma db push` or baseline/squash migrations)

## Gate 3 — Build & Code Quality
- [x] Clean isolated `npm ci`, `prisma:validate`, `prisma:generate`, `typecheck`, and `lint` verified
- [x] `apps/api/vitest.config.ts` (`testTimeout: 15000`) added to prevent cold-start parallel test timeouts
- [x] `npm run typecheck` passes (`0` errors)
- [x] `npm run build` passes (`vite v6.4.6`)
- [x] ESLint reports `0` errors and `0` production source warnings (`630` test-only warnings)

## Gate 4 — Application Functionality
- [x] Automated tests pass: `@skillswap/api` **373 passed, 1 skipped**; `@skillswap/web` **13 passed** (**386 passed, 1 skipped**)
- [x] Multi-user E2E Scenarios A–H verified (auth/privacy, discovery/availability/skill exchange, idempotent chat, media signaling, Yjs CRDT + viewer RBAC, whiteboard + viewer RBAC, learning milestones, moderation + account deletion)
- [x] Authenticated Chrome CDP browser verification passed across all 9 core authenticated routes on desktop (`1440×900`) and mobile (`375×812`) with `0` overflow and `0` runtime exceptions
- [ ] Cross-NAT WebRTC media transport with production TURN server (requires staging/TURN environment)

## Gate 5 — Production Infrastructure
- [x] `Dockerfile.api`, `Dockerfile.web`, `docker-compose.yml`, `nginx.conf`, `.github/workflows/ci.yml`, `/api/health`, and graceful shutdown validated statically
- [ ] Live Docker container build & startup (`docker` CLI unavailable on Windows host)
- [ ] Live Cloudflare R2 bucket integration test (`R2_*` credentials unavailable locally; skipped by design)

## Gate 6 — Release Documentation
- [x] `docs/final-dependency-audit.md`, `docs/deployment-guide.md`, `docs/release-checklist.md`, and `docs/phase-10-report.md` complete
