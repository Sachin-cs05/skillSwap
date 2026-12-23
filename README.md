# SkillSwap

**Learn together. Grow together.**

SkillSwap is a peer-to-peer learning and academic collaboration platform built for students. It helps learners discover compatible study partners, build academic connections, coordinate study sessions, message and call in real time, share study resources, and collaborate on code and whiteboards in unified study spaces.

---

## Implemented Features

- **Authentication & Security:** Registration, login, logout, email verification, password reset, Argon2id password hashing, JWT access/refresh tokens in HttpOnly cookies, refresh token rotation with reuse detection, CSRF origin checks, and rate limiting.
- **Student Profiles:** Academic details (college, degree, branch, semester), bio, spoken languages, preferred learning mode, profile visibility (`PUBLIC`, `CAMPUS_ONLY`, `CONNECTIONS_ONLY`), teaching skills, and learning goals.
- **Partner Discovery & Connections:** Compatibility-ranked partner discovery with filters, student search, friend requests (send/accept/decline/cancel), connections management, saved partners, and user blocking.
- **Real-Time Messaging & WebRTC Calls:** Direct 1:1 conversations, code/link/text message support, read receipts, typing indicators, online presence, and peer-to-peer WebRTC audio/video calling via Socket.IO signaling.
- **Study Sessions & Calendar:** Session proposals, invitations, accept/decline/reschedule workflows, availability conflict detection, automated session reminders, and RFC 5545 `.ics` calendar export.
- **Knowledge-Sharing Workspace:** Shared notes, links, code snippets, and file attachments using local filesystem storage (development) or Cloudflare R2 S3-compatible storage (production) with magic-byte validation and background storage reconciliation.
- **Collaborative Code Workspaces:** Multi-document Monaco Editor workspaces synchronized via Yjs CRDT over Socket.IO, role-based access (`OWNER`, `EDITOR`, `VIEWER`), live awareness/cursors, and versioned document revisions.
- **Interactive Study Rooms & Whiteboards:** Virtual study rooms with a collaborative digital whiteboard, revision checkpoints, and integrated WebRTC media panel.
- **Dashboard, Search & Preferences:** Student dashboard summary, persistent real-time notifications, permission-aware global search (`Ctrl+K` / `⌘K`), and light/dark/system theme preferences.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend (`apps/web`)** | React 18, TypeScript, Vite 6, Tailwind CSS 3, React Router 7, Monaco Editor, Yjs (`y-monaco`, `y-protocols`), Socket.IO Client, Lucide Icons |
| **Backend (`apps/api`)** | Node.js, Express.js, TypeScript, Socket.IO, Yjs, Zod, Argon2id (`@node-rs/argon2`), JWT (`jsonwebtoken`), Nodemailer / Resend, AWS SDK S3 (Cloudflare R2) |
| **Database & ORM (`prisma`)** | PostgreSQL 14+, Prisma ORM |
| **Shared (`packages/shared`)** | Shared TypeScript DTOs, constants, API endpoint definitions, Socket.IO event names (`@skillswap/shared`) |
| **Tooling & Ops** | npm workspaces, Vitest, Supertest, ESLint, Prettier, Docker, Docker Compose, Nginx, GitHub Actions |

---

## Architecture Overview

```text
.
├── apps/
│   ├── api/                 # Express REST API, Socket.IO real-time engine, Prisma access, storage & workers
│   │   ├── src/
│   │   │   ├── config/      # Environment validation (Zod) and Prisma client singleton
│   │   │   ├── controllers/ # HTTP request handlers
│   │   │   ├── middleware/  # Auth, CSRF, rate limiting, validation, error handling
│   │   │   ├── routes/      # Mounted /api/* route modules
│   │   │   ├── scripts/     # Dev seed & Cloudflare R2 storage migration CLI
│   │   │   ├── services/    # Domain logic, email, WebRTC ICE, storage & reconciliation
│   │   │   └── socket/      # Socket.IO auth, presence, chat, WebRTC, Yjs & whiteboard sync
│   │   └── tests/           # Vitest + Supertest API test suites
│   └── web/                 # React + Vite SPA
│       ├── public/          # PWA manifest, service worker, static images
│       └── src/             # Pages, components, context providers, API client, Yjs provider
├── packages/
│   └── shared/              # Workspace package (@skillswap/shared) compiled to dist/
├── prisma/
│   ├── schema.prisma        # PostgreSQL schema (22 models)
│   └── migrations/          # Historical Prisma migrations
├── .github/workflows/       # GitHub Actions CI pipeline
├── docker-compose.yml       # PostgreSQL + API + Nginx Web containers
├── Dockerfile.api           # Multi-stage API container image
├── Dockerfile.web           # Multi-stage Vite + Nginx container image
└── nginx.conf               # Reverse proxy (/api and /socket.io) & SPA routing
```

> **Note on Internal Identifiers:** The user-facing product name is **SkillSwap**. Existing internal workspace package names (`@skillswap/shared`, `@skillswap/api`, `@skillswap/web`), cookie names, database schema/tables, and `localStorage` keys are intentionally preserved for backward compatibility.

---

## Prerequisites

- **Node.js:** `>= 20.0.0` (see `.nvmrc`)
- **npm:** `>= 10.0.0`
- **PostgreSQL:** `14+` (local instance, Docker container, or managed PostgreSQL)

---

## Local Installation & Setup

### 1. Clone and Install Dependencies

```bash
git clone <repository-url>
cd SkillSwap
npm install
```

### 2. Configure Environment Variables

Copy the template and adjust values for local development:

```bash
cp .env.example .env
```

Review `.env` and ensure `DATABASE_URL` points to a local or dedicated development PostgreSQL database. Never commit `.env` to source control.

See [`.env.example`](./.env.example) for the full list of variables organized across:
1. Application configuration (`NODE_ENV`, `APP_ENV`, `PORT`, `WEB_ORIGIN`, `APP_BASE_URL`)
2. Database configuration (`DATABASE_URL`)
3. Authentication and cookie configuration (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`)
4. Frontend API configuration (`VITE_API_BASE_URL`, `VITE_SOCKET_URL`)
5. Email configuration (`EMAIL_PROVIDER`, `EMAIL_FROM`, `RESEND_API_KEY`, `SMTP_*`)
6. Cloud storage configuration (`STORAGE_PROVIDER`, `R2_*`, `LEGACY_UPLOADS_DIR`)
7. WebRTC configuration (`STUN_SERVERS`, `TURN_SERVER`, `TURN_USERNAME`, `TURN_CREDENTIAL`)
8. Background worker configuration (`STORAGE_RECONCILIATION_*`)

### 3. Database Setup

Validate the schema, generate the Prisma client, and apply migrations to your development database:

```bash
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate
```

*(For a non-migration schema sync in a clean local database, you can use `npx prisma db push`.)*

Optionally, populate repeatable **development-only sample data** (skills and two sample student accounts labeled `[Development Sample]` — refused automatically if `NODE_ENV=production`):

```bash
npm run prisma:seed
```

### 4. Build Shared Package & Start Development Servers

```bash
npm run build:shared
npm run dev
```

Default local endpoints:
- **Web Application:** `http://localhost:5173`
- **API Server:** `http://localhost:5000`
- **API Health Check:** `http://localhost:5000/api/health`

---

## Available Scripts

Run commands from the repository root:

| Command | Description |
|---|---|
| `npm run dev` | Runs `@skillswap/api` and `@skillswap/web` concurrently in watch mode. |
| `npm run dev:api` | Starts only the Express + Socket.IO backend in watch mode. |
| `npm run dev:web` | Starts only the Vite frontend dev server. |
| `npm run build:shared` | Compiles `packages/shared` (`@skillswap/shared`) into `dist/`. |
| `npm run build:api` | Compiles `apps/api` into `apps/api/dist/`. |
| `npm run build:web` | Type-checks and builds `apps/web` into `apps/web/dist/`. |
| `npm run build` | Builds `shared`, `api`, and `web` in sequence. |
| `npm run typecheck` | Builds `shared` and runs `tsc --noEmit` across all workspaces. |
| `npm run lint` | Runs ESLint across the monorepo. |
| `npm run format` | Formats source files with Prettier. |
| `npm run format:check` | Verifies Prettier formatting without modifying files. |
| `npm test` | Runs backend Vitest suites (`apps/api/tests`). |
| `npm run test:watch` | Runs Vitest in interactive watch mode. |
| `npm run prisma:validate` | Validates `prisma/schema.prisma`. |
| `npm run prisma:generate` | Generates Prisma Client. |
| `npm run prisma:migrate` | Runs `prisma migrate dev` against your local DB. |
| `npm run prisma:seed` | Seeds repeatable development sample data (blocked in production). |
| `npm run storage:migrate:dry-run` | Runs the R2 storage migration inventory scan in read-only dry-run mode. |

---

## Testing & Environment Separation

- **Automated Tests (`npm test`):** Backend tests live in `apps/api/tests/` (19 files) and use Vitest + Supertest with mocked Prisma/service boundaries.
- **Test Isolation:** When `NODE_ENV=test`, `apps/api/src/config/env.ts` skips loading root `.env` (loading `.env.test` only if present) and falls back to an isolated local test `DATABASE_URL` (`skillswap_test`) so test runs cannot accidentally target development or production databases.
- **Gated R2 Integration Suite:** `apps/api/tests/storage_integration_r2.test.ts` is skipped by default unless `STORAGE_INTEGRATION_TESTS=true` and `STORAGE_TEST_BUCKET` are explicitly provided in a non-production environment.
- **Staging & Production:** Staging and production should run with `NODE_ENV=production` (and `APP_ENV=staging` / `APP_ENV=production`), unique 32+ character secrets, dedicated PostgreSQL databases, `STORAGE_PROVIDER=r2`, and explicit `WEB_ORIGIN` / `APP_BASE_URL` values.

---

## Production Build & Docker Setup

### Standard Production Build

```bash
npm ci
npm run prisma:generate
npm run build
```

When `VITE_API_BASE_URL` is not provided during `npm run build:web`, production builds default to same-origin `/api` and `window.location.origin` for Socket.IO, allowing reverse-proxy deployments (such as Nginx) to work without hardcoded `localhost` URLs. For split-origin hosting (e.g., Vercel + Render), set `VITE_API_BASE_URL` at build time.

### Docker Compose

Create a `.env` file (or export environment variables with strong production secrets) and run:

```bash
docker compose up --build -d
```

Services started:
- `postgres` (`postgres:16-alpine`) on port `5432`
- `api` (`Dockerfile.api`) on port `5000`
- `web` (`Dockerfile.web` + `nginx.conf`) on port `80`, proxying `/api/` and `/socket.io/` to `api:5000`

---

## Known Limitations

- **ESLint Warnings:** `npm run lint` currently reports ~601 warnings (`@typescript-eslint/no-explicit-any` and a few unused variables in `auth.service.ts`), scheduled for cleanup in a later phase.
- **Frontend Tests:** Automated unit/component tests are currently implemented only for `apps/api`; `apps/web` does not yet have a test suite.
- **Google SSO UI Notice:** The "Continue with Google" button on login/registration pages displays an informational notice rather than an active OAuth backend flow.
- **Bundle Size:** The production Vite build produces a large `vendor-editor` chunk (~2.85 MB uncompressed) due to Monaco Editor bundling.

---

## Security Considerations

- Never commit `.env` files, database URLs, R2 keys, SMTP/Resend API keys, or JWT secrets.
- Replace all default development secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`) with cryptographically random 32+ character values before deploying; `env.ts` blocks startup in `NODE_ENV=production` if development placeholders are detected.
- In production, `STORAGE_PROVIDER=r2` is recommended over `local` filesystem storage, and `EMAIL_PROVIDER` should be set to `smtp` or `resend` rather than `development` (which logs verification/reset links to stdout).
- Set `WEB_ORIGIN` and `APP_BASE_URL` to your exact frontend HTTPS origin(s); cookie-authenticated mutating routes enforce CSRF origin/referer verification.

---

## Troubleshooting

1. **Stale `@skillswap/shared` exports or import errors:**
   Run `npm run build:shared` before running API tests or typechecking (`npm run typecheck` does this automatically).
2. **`@prisma/client` not initialized:**
   Run `npm run prisma:generate`.
3. **Database connection errors (`P1001`):**
   Ensure PostgreSQL is running and `DATABASE_URL` in `.env` matches your local or managed database instance.
4. **Port `5000` or `5173` already in use (`EADDRINUSE`):**
   Stop the conflicting process or change `PORT` in `.env` and update `VITE_API_BASE_URL` accordingly.
5. **CORS or CSRF errors locally:**
   Ensure `WEB_ORIGIN` in `.env` matches the exact browser origin (e.g., `http://localhost:5173`). Comma-separated origins are supported.
