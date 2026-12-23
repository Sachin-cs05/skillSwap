# SkillSwap Release Checklist (`1.0.0-rc.2`)

## Gate 1 — Dependency Security
- [x] `npm audit --omit=dev` and `npm audit` inspected in Phase 11
- [x] Non-breaking patches applied (`ws`, `engine.io`, `engine.io-client`, `socket.io-adapter`, `react-router`, `react-router-dom`, `semver`, `vite`, `cross-spawn`)
- [x] Remaining 7 `--omit=dev` findings (`zod` v4, `dompurify`/`monaco-editor@0.58.0`, `prisma`/`@prisma/config`/`deepmerge-ts`/`effect`) analyzed and documented in `docs/final-dependency-audit.md`

## Gate 2 — Database
- [x] `npm run prisma:validate` & `npm run prisma:generate` pass (`v6.19.3`)
- [x] Live schema parity verified (`prisma migrate diff` → `No difference detected.`)
- [x] Broken cumulative `20261023_*` snapshots consolidated into clean `20261222_000000_peerlume_baseline` (25 types, 37 tables, 83 indexes, 0 duplicates)
- [x] `.github/workflows/ci.yml` updated to run `npx prisma migrate deploy` idempotency verification on fresh `postgres:16-alpine`
- [ ] Operator-approved baseline adoption (`prisma migrate resolve --applied`) on existing Neon DB (`neondb`)

## Gate 3 — Build & Code Quality
- [x] `npm ls --depth=0` verified
- [x] `npm run typecheck` passes (`0` errors)
- [x] `npm run lint` passes (`0` errors, `0` production source warnings, `630` test warnings)
- [x] `npm run build` passes across `@skillswap/shared`, `@skillswap/api`, `@skillswap/web`
- [x] Consistent version `1.0.0-rc.2` across root, workspace `package.json` files, `package-lock.json`, and `APP_VERSION`

## Gate 4 — Application Functionality
- [x] Automated tests pass: `@skillswap/api` **377 passed, 1 skipped**; `@skillswap/web` **13 passed** (**390 passed, 1 skipped**)
- [x] Authenticated Chrome CDP passed **36/36** checks (`9` routes × `4` viewports: `1440px`, `1024px`, `375px`, `320px`)
- [ ] Cross-NAT WebRTC TURN media traversal (requires staging TURN server)

## Gate 5 — Production Infrastructure
- [x] Production `env.ts` secret/origin guards, `/api/health/live` & `/api/health/ready` (`503` on DB disconnect), `Dockerfile.api` `/app/uploads`, and `docker-compose.yml` (`migrate` job, `uploads_data`, no fallback secrets) implemented & tested
- [ ] Live Docker stack build/run (`docker` CLI unavailable locally)
- [x] Live Backblaze B2 storage provider integration (`tests/storage_integration_b2.test.ts`: `4/4` tests passed in `10.72s` — upload/metadata, SHA-256 download, `300s` presigned URL, deletion & version cleanup)
- [ ] Production Backblaze B2 cutover (`STORAGE_PROVIDER=b2`) & existing file migration (integration verified; cutover and file migration not yet performed)
- [ ] Live Cloudflare R2 integration (`R2_*` credentials absent locally)

## Gate 6 — Release Documentation
- [x] `docs/phase-11-report.md`, `docs/database-migration-guide.md`, `docs/production-infrastructure.md`, `docs/final-dependency-audit.md`, `docs/performance-report.md`, `docs/final-integration-qa.md`, `docs/deployment-guide.md`, `docs/release-checklist.md`, `README.md`, and `CHANGELOG.md` complete
