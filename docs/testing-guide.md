# SkillSwap Testing Guide

## 1. Testing Architecture

SkillSwap uses a three-tier automated testing strategy across the npm workspace monorepo:

- **Backend Unit & Integration Tests (`apps/api/tests/*.test.ts`)**: Vitest + Supertest + `socket.io-client` + Prisma covering authentication, security/authorization, discovery, availability matching, skill exchanges, real-time messaging, calling signaling, Yjs CRDT synchronization, whiteboard persistence, storage lifecycle/reconciliation, learning progress, and moderation.
- **Frontend Component & API Client Tests (`apps/web/tests/*.test.ts(x)`)**: Vitest + React `renderToStaticMarkup` + `fetch` mocking covering the modular API client (`api_client_8_1.test.ts`), dashboard summary/error handling (`dashboard_hook_9_1.test.tsx`), and Phase 4/5 UI design system and accessibility semantics (`ui_design_system.test.tsx`).
- **Browser & Live Multi-User Verification**: Headless Chrome CDP verification against `vite preview` (`127.0.0.1:4173`) and live multi-user API/Socket.IO journeys against an isolated API instance.

## 2. Available Commands

```bash
# Run all workspace tests (API + Web)
npm test

# Run backend tests only
npm run test --workspace=@skillswap/api

# Run frontend tests only
npm run test --workspace=@skillswap/web

# Run TypeScript checks across all workspaces
npm run typecheck

# Run ESLint across all workspaces
npm run lint

# Validate Prisma schema and generate client
npm run prisma:validate
npm run prisma:generate
```

## 3. Test Environment & Database Isolation

- **Never run destructive test scripts against a production database or bucket.**
- CI (`.github/workflows/ci.yml`) provisions an isolated `postgres:16-alpine` service (`skillswap_test`) and sets `NODE_ENV=test` with test-only JWT/cookie secrets.
- For local multi-user E2E runs against a shared PostgreSQL instance:
  - Create uniquely timestamped synthetic accounts (e.g., `p8a_<timestamp>@skillswap.test`).
  - Clean up all synthetic test users and cascaded records in a `finally` block (`prisma.user.deleteMany`) or via `POST /api/trust/account/delete`.
  - Keep `STORAGE_PROVIDER=local` in local/CI test runs so real Cloudflare R2 buckets are never touched unless `STORAGE_TEST_BUCKET` / R2 test credentials are explicitly configured.

## 4. Storage Integration Testing

- `apps/api/tests/storage_r2_phase2_1.test.ts` is **environment-gated**: it skips automatically when `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET_NAME` are absent.
- Local storage validation, magic-byte enforcement, path traversal checks, and lease-fenced reconciliation (`storage_lifecycle_security_phase2_4.test.ts`, `storage_reliability_worker_phase2_4.test.ts`) always execute in `npm test`.
