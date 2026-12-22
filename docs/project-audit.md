# Project Audit — PeerLume (Baseline & Phase 1 Scope)

**Date:** 2026-12-21  
**Scope:** Phase 1 — Task 1.1 Repository Inspection and Baseline Audit  
**Repository:** `d:\Sachin Drive\Projects\SkillSwap` (branch `main`, clean working tree at audit start)

---

## 1. Current Project Architecture

PeerLume is a peer-to-peer student learning and academic collaboration platform structured as an npm workspaces monorepo (`packages/*`, `apps/*`).

### Workspace Packages

| Workspace | Package Name | Purpose & Stack |
|---|---|---|
| Root | `skillswap-monorepo` | Workspace orchestration, ESLint, Prettier, Prisma CLI (`prisma/schema.prisma`), Docker & CI config. |
| `packages/shared` | `@skillswap/shared` | Shared TypeScript DTOs, API endpoint constants, Socket.IO event names, language templates, HTTP status codes. |
| `apps/api` | `@skillswap/api` | Express.js REST API, Prisma Client (`@prisma/client`), Socket.IO real-time server, Yjs document/whiteboard sync, Argon2id + JWT HttpOnly cookie auth, Nodemailer/Resend email service, Cloudflare R2 / local storage providers, background reminder & reconciliation schedulers, Vitest + Supertest suite. |
| `apps/web` | `@skillswap/web` | React 18 + TypeScript + Vite 6 SPA, Tailwind CSS 3, React Router 7, Monaco Editor + Yjs CRDT collaboration, WebRTC calling hooks, Socket.IO client, PWA service worker + manifest. |

### Data & Infrastructure Layer

- **Database:** PostgreSQL with Prisma ORM (`v6.19.3`), 22 models defined in `prisma/schema.prisma`, 7 migration folders under `prisma/migrations/`.
- **Storage:** Pluggable `StorageProvider` (`local` filesystem for dev/test, `r2` S3-compatible Cloudflare R2 for cloud) with magic-byte signature validation and a `StorageReconciliation` recovery worker.
- **Deployment / Containers:** `Dockerfile.api`, `Dockerfile.web`, `docker-compose.yml`, `nginx.conf`, `vercel.json`, and `.github/workflows/ci.yml`.

### Implemented Core Features (Preserved)

- Student authentication (register, login, logout, refresh token rotation & reuse detection, email verification, password reset)
- Student profiles, teaching skills, learning goals, and visibility controls
- Partner discovery & compatibility scoring, friend requests, friendships, saved partners, and user blocking
- Real-time 1:1 messaging, typing indicators, online presence, and WebRTC audio/video calling
- Study session scheduling, availability conflict checking, rescheduling proposals, reminders, and `.ics` calendar export
- Knowledge-sharing workspace (notes, links, code snippets, file uploads/downloads)
- Collaborative code workspaces (Monaco + Yjs CRDT, multi-document tabs, revision history)
- Interactive study rooms with collaborative whiteboard, revision snapshots, and WebRTC media
- Persistent notifications and global permission-aware search

---

## 2. Baseline Verification Results

Observed on Node.js `v24.11.1` / npm `11.6.2` before Phase 1 edits:

| Check | Command | Baseline Result | Notes |
|---|---|---|---|
| Workspace resolution | `npm ls --depth=0` | **Passed** | `@skillswap/shared` linked via workspace junction in `node_modules`. |
| Prisma validation | `npm run prisma:validate` | **Passed** | `prisma/schema.prisma` valid. |
| Prisma client generation | `npm run prisma:generate` | **Passed** | Generated `@prisma/client` v6.19.3. |
| Shared package build | `npm run build:shared` | **Passed** | Updated stale `packages/shared/dist`. |
| Monorepo typecheck | `npm run typecheck` | **Passed** | `shared`, `api`, and `web` all passed `tsc --noEmit`. |
| ESLint | `npm run lint` | **Passed (0 errors, 601 warnings)** | 598 `@typescript-eslint/no-explicit-any` + 3 `@typescript-eslint/no-unused-vars`. |
| Automated tests (concurrent run) | `npm test` | **Failed (3/306)** | 1 failure from stale pre-existing `packages/shared/dist` (`health.test.ts` tagline mismatch before `build:shared`), 2 timeouts (5000ms) under parallel CPU contention. |
| Automated tests (standalone) | `npm test` | **Passed (18 files / 305 tests passed, 1 file / 1 test skipped)** | `storage_integration_r2.test.ts` intentionally skipped when `STORAGE_INTEGRATION_TESTS` / `STORAGE_TEST_BUCKET` are unset. |
| Production build | `npm run build` | **Passed** | `shared`, `api`, and `web` built cleanly; Vite warns on `vendor-editor` chunk size (~2.85 MB). |

*(Note: Historical observation about "platform-specific dependencies blocking automated testing" did not reproduce on the current Windows environment; Vitest ran cleanly once `packages/shared` was built and tests were run without concurrent build CPU contention.)*

---

## 3. Identified Problems

| ID | Severity | Category | Description & Affected Files |
|---|---|---|---|
| **AUD-01** | **High** | Test Safety / Env | `apps/api/src/config/env.ts` unconditionally loads root `.env` even when `NODE_ENV=test`. During `npm test`, `health.test.ts` and `production_security_audit.test.ts` hit the real `DATABASE_URL` configured in `.env` (observed ~3.5s query latency in `GET /api/health`), risking accidental reads/writes against non-test databases. |
| **AUD-02** | **High** | Secrets & Env Hygiene | Local untracked `.env` contains duplicate variable keys (`WEB_ORIGIN` x3, `APP_BASE_URL` x3) and active credentials (`DATABASE_URL`, `RESEND_API_KEY`, `SMTP_USER`, `SMTP_PASS`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`). Not tracked in Git (`git ls-files .env` empty), but requires rotation awareness if archived/shared. |
| **AUD-03** | **High** | Docker Hygiene | Missing `.dockerignore` file. Docker builds (`Dockerfile.api`, `Dockerfile.web`) include `node_modules`, `.git`, `.env`, `dist`, local `uploads/`, and cache files in the build context. |
| **AUD-04** | **Medium** | Repo Hygiene | Generated/runtime files are committed in Git: `.storage-reconciliation-store.json`, `apps/api/.storage-reconciliation-store.json`, and `apps/api/PHASE_2_3_MIGRATION_DRY_RUN_REPORT.md` (which also contains an absolute local machine path). Cache folders `apps/api/node_modules/.vite`, `apps/web/node_modules/.vite`, `apps/web/node_modules/.vite-temp`, and empty `apps/api/uploads/` exist locally. |
| **AUD-05** | **Medium** | Deployment / Networking | `apps/web/src/services/api.ts` and `apps/web/src/context/SocketContext.tsx` fall back to `http://localhost:5000/api` even in production builds (`import.meta.env.PROD`), breaking same-origin Nginx reverse-proxy deployments (`docker-compose.yml` + `nginx.conf`). |
| **AUD-06** | **Medium** | Env Documentation | `.env.example` is missing `RESEND_API_KEY`, `STORAGE_RECONCILIATION_ENABLED`, `STORAGE_RECONCILIATION_INTERVAL_MS`, `STORAGE_RECONCILIATION_PERSISTENT_DISK_PATH`, and `LEGACY_UPLOADS_DIR`, and uses legacy `SkillSwap` naming. |
| **AUD-07** | **Medium** | Product Branding | Inconsistent branding across user-facing surfaces (`SkillSwap`, `WhyLearnPeerSection` / `LearnPeer`, inconsistent tagline punctuation `Learn Together, Grow Together` vs `Learn Together. Grow Together.`). Target identity is **PeerLume**. |
| **AUD-08** | **Medium** | Scripts & Docs | `README.md` references missing scripts (`npm run format`, `npm --workspace=@skillswap/api run test:watch`), omits several env vars (`R2_*`, `RESEND_API_KEY`, `STORAGE_RECONCILIATION_*`), and uses old `SkillSwap` branding. |
| **AUD-09** | **Medium** | Docker Config | `docker-compose.yml` uses obsolete top-level `version: '3.8'`, hardcodes `skillswap_prod_*` fallback secrets, and omits `STORAGE_PROVIDER` / R2 / WebRTC env passthroughs. |
| **AUD-10** | **Low** | Dependencies | `apps/api/package.json` mixes `@types/express: ^5.0.0` with `express: ^4.21.2`, and `nodemailer: ^10.2.1` with `@types/nodemailer: ^8.0.2`. Compiles cleanly via lockfile; avoid unprompted major upgrades in Phase 1. |
| **AUD-11** | **Low** | Code Quality | 601 ESLint warnings: 598 `@typescript-eslint/no-explicit-any` across API services/controllers and `apps/web/src/services/api.ts`, plus 3 unused variable warnings in `apps/api/src/services/auth.service.ts` (`session` x2, `newSession` x1). |
| **AUD-12** | **Low** | Functional / Deferred | `apps/api/src/services/studyRoom.service.ts` (`endStudyRoom`) passes `room.id` instead of `defaultBoard.id` to `whiteboardSyncService.saveBoardNow`; `apps/web/src/services/api.ts` calendar export reads unused `localStorage.getItem('token')`; `LoginPage`/`RegisterPage` show a Google SSO placeholder notice without backend OAuth; `apps/web` has no automated test suite. |

---

## 4. Fixes Targeted for Phase 1

- **Task 1.2 (Cleanup & Hygiene):** Remove tracked generated runtime files (`.storage-reconciliation-store.json`, `apps/api/.storage-reconciliation-store.json`, `apps/api/PHASE_2_3_MIGRATION_DRY_RUN_REPORT.md`) and stale cache/empty upload dirs; update `.gitignore` and create `.dockerignore`; verify no credentials are tracked in Git.
- **Task 1.3 (Consistent Branding):** Standardize all user-facing branding to **PeerLume** (`Learn together. Grow together.`) across `apps/web`, `apps/api`, `packages/shared`, email templates, `.ics` exports, PWA manifest, `README.md`, Docker/CI titles, while preserving internal contracts (`@skillswap/*` packages, DB schema/names, cookie names, `localStorage` keys, API routes, JWT issuer, env var names).
- **Task 1.4 (Environment & Dev Setup):** Isolate `NODE_ENV=test` from root `.env` production/remote credentials, support production same-origin `/api` and Socket.IO defaults when `VITE_API_BASE_URL` is unset, parse comma-separated `WEB_ORIGIN` cleanly, organize `.env.example` into 8 documented sections, align `docker-compose.yml`, add missing root/workspace scripts (`format`, `format:check`, `test:watch`, `prisma:seed` if dev seed added), add an idempotent development-only seed script, and rewrite `README.md` accurately.

---

## 5. Deferred Problems & Recommended Future Phases

- **Phase 2 (Type Safety & Code Quality):** Eliminate the 598 `no-explicit-any` and 3 unused-var ESLint warnings; align `@types/express` with Express 4.x; tighten strictness.
- **Phase 3 (Functional & Bug Fixes):** Fix `endStudyRoom` whiteboard `boardId` bug in `studyRoom.service.ts`; remove dead `localStorage.getItem('token')` in `calendarExport` (`api.ts`); implement or remove Google SSO button depending on product scope; add frontend Vitest + React Testing Library tests; consider Monaco dynamic chunk optimization.
- **Phase 4 (Design System & Visual Redesign):** Full UI/UX design system standardization and landing page copy/visual polish.
