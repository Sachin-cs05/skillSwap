# SkillSwap Final Dependency Security Audit & Runtime Review

**Final Classification:** **REMEDIATED WITH DOCUMENTED RESIDUAL RISKS**

---

## 1. Initial vs. Final Vulnerability Counts

### Production / `--omit=dev` Audit (`npm audit --omit=dev`)

| Metric | Phase 10 Baseline (`monaco@0.57.0`, `zod@3.25.76`) | Post-Monaco (`0.58.0`) & Post-Zod (`4.6.7`) | Final (`npm audit --omit=dev`) |
|---|---:|---:|---:|
| Critical | 0 | 0 | 0 |
| High | 6 | 5 | **5** |
| Moderate | 0 | 1 | **1** |
| Low | 1 | 0 | 0 |
| **Total (`--omit=dev`)** | **7** | **6** | **6** |

> **Important Note on `npm audit --omit=dev` vs. Docker Runtime Container**:
> In the workspace lockfile, `prisma@6.19.3` is marked `devOptional: true` (via `@prisma/client`'s `peerOptional prisma:"*"` and `devDependencies`), so `npm audit --omit=dev` continues to report `prisma` → `@prisma/config` (`deepmerge-ts`, `effect`) when `prisma` is present in `node_modules`. After isolating `Dockerfile.api` into `migrator` and `runner` stages, the **API runtime container (`peerlume_api`)** installs only `@skillswap/api` and `@skillswap/shared` production dependencies (`npm ci --omit=dev --workspace=@skillswap/api --workspace=@skillswap/shared --include-workspace-root`) plus pre-generated `.prisma/client` artifacts — excluding `prisma`, `@prisma/config`, `deepmerge-ts`, `effect`, `vitest`, `tinypool`, `monaco-editor`, and `dompurify` from the API runtime image.

### Full Workspace Audit (`npm audit`, including `devDependencies`)

| Metric | Count | Scope |
|---|---:|---|
| Critical | 2 | `tinypool <=2.1.1` (transitive via `vitest@3.2.7`, dev/test only) |
| High | 5 | `deepmerge-ts`, `effect` (`prisma` CLI/config), `dompurify` (`monaco-editor` web client) |
| Moderate | 2 | `monaco-editor >=0.54.0-dev` (transitive `dompurify`), `@vitest/mocker <=4.1.11` (dev/test only) |
| Low | 0 | — |
| **Total (`npm audit`)** | **9** | — |

---

## 2. Resolved Advisory IDs

1. **Zod (`3.25.76` → `4.6.7`)**:
   - `GHSA-mrhx-c7xc-m3w5` (`zod <4.6.6`, High) — **Resolved**.
2. **DOMPurify (`3.4.15` → `3.4.17` via `monaco-editor@0.58.0`)**:
   - `GHSA-p98j-92pf-mc4p` (`IN_PLACE` afterSanitize hook DOM XSS) — **Resolved**.
   - `GHSA-6688-9rhm-gjv2` (`IN_PLACE` rawtext root reparse) — **Resolved**.
   - `GHSA-c6gr-qvv4-5v3f` (SMIL `attributeName=href` guard bypass) — **Resolved**.
   - `GHSA-cg2g-xh64-v4q7` (`SAFE_FOR_TEMPLATES` split template expression bypass) — **Resolved**.
   - `GHSA-mrv2-3pqr-j5jr` (`IN_PLACE` incomplete fix bypass) — **Resolved**.

---

## 3. Remaining Advisories, Versions, Exposure & Reachability

### A. `dompurify@3.4.17` (via `monaco-editor@0.58.0`)
- **Remaining Advisories**:
  - `GHSA-qm7q-q8h9-jg8q` (High, `dompurify <3.4.18` — `SAFE_FOR_TEMPLATES` bypass via nested `<form>` and orphaned end tags)
  - `GHSA-hrxw-jjj6-2g2j` (High, `dompurify <3.5.0` — `SAFE_FOR_TEMPLATES` bypass via nested `<form>`)
  - `monaco-editor >=0.54.0-dev` (Moderate — transitive `dompurify` dependency flag)
- **Exposure**: Browser client (`apps/web` static bundle), lazy-loaded only on `/code/:id` and `/workspace` (`vendor-editor`). Not present in the API server runtime.
- **Reachability Assessment**: SkillSwap does not import or call `dompurify` directly anywhere in `apps/web/src`. Monaco Editor invokes DOMPurify internally for editor markdown/hover sanitization rather than `SAFE_FOR_TEMPLATES` template-reparse workflows.
- **Upstream Blocker**: Both `monaco-editor@0.58.0` (`latest`) and `monaco-editor@0.59.0-dev-20261222` (`next`) pin exact `"dompurify": "3.4.17"`. `npm audit fix --force` proposes downgrading to `monaco-editor@0.53.0`, which is an incompatible breaking downgrade.
- **Recommended Review Date**: Re-check `monaco-editor` releases monthly (next review: **2027-01-22**) and upgrade once upstream bumps `dompurify >= 3.5.0`.

### B. `prisma@6.19.3` → `@prisma/config@6.19.3` → `deepmerge-ts@7.1.5` & `effect@3.21.0`
- **Remaining Advisories**:
  - `GHSA-ggr8-5vv4-36mx` (`deepmerge-ts <8.0.0`, High — stack exhaustion when merging recursive object graphs)
  - `GHSA-7589-6fvf-x4pw` (`effect <=3.22.0`, High — ReDoS in `Schema.TemplateLiteral` compiled regex)
- **Exposure**: **Build-time / migration CLI only** (`npx prisma generate`, `npx prisma migrate deploy` in the `migrate` container and CI). **Not imported by `apps/api/src`** (which uses `@prisma/client@6.19.3` + `.prisma/client` only) and **omitted from the `Dockerfile.api` `runner` runtime stage**.
- **Reachability Assessment**: Untrusted HTTP, WebSocket, or user inputs cannot reach `@prisma/config`, `deepmerge-ts`, or `effect`.
- **Upstream Blocker**: `prisma@6.19.3` pins `@prisma/config@6.19.3` with exact versions `deepmerge-ts@7.1.5` and `effect@3.21.0`. Even `prisma@7.10.1` and `8.0.0-rc.45` remain within the `prisma` advisory range, and a Prisma major upgrade (v6 → v7/v8) introduces breaking config/driver-adapter changes requiring explicit project-owner approval.

### C. `vitest@3.2.7` → `@vitest/mocker@3.2.7` & `tinypool@1.1.1` (Dev/Test Only)
- **Remaining Advisories**:
  - `GHSA-5gmw-xhrv-c9v3` (`tinypool <=2.1.0`, Critical — Prototype Pollution gadget in worker options)
  - `GHSA-85c8-ppgw-ccpr` (`tinypool <2.1.2`, Critical — Prototype Pollution gadget in `run()` options)
  - `GHSA-82fw-gwwq-j7x9` (`@vitest/mocker <4.1.11`, Moderate — Path Traversal via Redirect Mock)
  - `GHSA-qxg6-89mg-rqv8` (`@vitest/mocker <4.1.12`, Moderate — unauthenticated manual mock registration)
- **Exposure**: `devDependencies` only — used exclusively during local/CI `vitest run` execution. Excluded from `Dockerfile.api` `runner` and `Dockerfile.web` production builds.
- **Upstream Blocker**: No `vitest@3.x` patch resolves `tinypool <2.1.2` or `@vitest/mocker <4.1.12`; remediation requires a semver-major upgrade to `vitest >=4.1.12` (or `latest` `5.1.2`).

---

## 4. Production Runtime Dependency Isolation (`Dockerfile.api` & `docker-compose.yml`)

- Updated [Dockerfile.api](file:///d:/Sachin%20Drive/Projects/SkillSwap/Dockerfile.api) with explicit multi-stage separation:
  - `builder`: installs full workspace dependencies, builds `@skillswap/shared`, runs `npx prisma generate`, and builds `@skillswap/api`.
  - `migrator`: retains `prisma` CLI and `prisma/` migrations for controlled `prisma migrate deploy` / `status` / `diff`.
  - `runner` (default `api` runtime image): runs `npm ci --omit=dev --workspace=@skillswap/api --workspace=@skillswap/shared --include-workspace-root` and copies only `/app/node_modules/.prisma`, `packages/shared/dist`, and `apps/api/dist`, stripping `prisma`, `@prisma/config`, `deepmerge-ts`, `effect`, `vitest`, `tinypool`, `monaco-editor`, and `dompurify` from the production API container.
- Updated [docker-compose.yml](file:///d:/Sachin%20Drive/Projects/SkillSwap/docker-compose.yml) so the `migrate` service explicitly targets `target: migrator`, while `api` uses the default `runner` stage.
- Updated [.github/workflows/docker-verification.yml](file:///d:/Sachin%20Drive/Projects/SkillSwap/.github/workflows/docker-verification.yml) so the `Verify API runtime Prisma Client & stripped dev/migration dependencies` step explicitly asserts inside `peerlume_api` that `@prisma/client` and `.prisma/client` are present while `prisma`, `@prisma/config`, `deepmerge-ts`, `effect`, `vitest`, `@vitest/mocker`, `tinypool`, `monaco-editor`, and `dompurify` are absent.
- **Required Follow-Up**: Because `Dockerfile.api`, `docker-compose.yml`, and `.github/workflows/docker-verification.yml` were modified and Docker CLI is not installed on this Windows host, trigger a fresh **SkillSwap Docker Verification** (`workflow_dispatch`) run on GitHub Actions after committing and pushing these changes.

---

## 5. Verification Results

- `npm ls --depth=0`: **PASSED** (`@prisma/client@6.19.3`, `prisma@6.19.3`, `zod@4.6.7`, `monaco-editor@0.58.0`)
- `npm run prisma:validate`: **PASSED**
- `npm run prisma:generate`: **PASSED** (`Prisma Client (v6.19.3)`)
- `npm run typecheck`: **PASSED** (`0` errors across `shared`, `api`, `web`)
- `npm run lint`: **PASSED** (`0` errors, `630` pre-existing test warnings, `0` production source warnings)
- `npm test`: **PASSED** — **398 passed, 1 skipped**
  - `@skillswap/api`: `33` passed, `1` skipped test files (`385` passed, `1` skipped tests)
  - `@skillswap/web`: `3` passed test files (`13` passed tests)
- `npm run build`: **PASSED** (`@skillswap/shared`, `@skillswap/api`, `@skillswap/web`)
- `npm audit --omit=dev`: **6 vulnerabilities** (`0` critical, `5` high, `1` moderate, `0` low)
- `npm audit`: **9 vulnerabilities** (`2` critical dev-only, `5` high, `2` moderate)
- **Live Docker Verification**: **Pending re-run** on GitHub Actions (`SkillSwap Docker Verification`) after committing `Dockerfile.api` and `docker-compose.yml` changes.

---

## 6. Final Release Recommendation

- **Classification**: **REMEDIATED WITH DOCUMENTED RESIDUAL RISKS**
- **Operator Acceptance Items**:
  1. Accept the documented upstream `monaco-editor@0.58.0` → `dompurify@3.4.17` pin (`GHSA-qm7q-q8h9-jg8q`, `GHSA-hrxw-jjj6-2g2j`) with lazy loading and no direct `SAFE_FOR_TEMPLATES` usage until upstream Monaco releases a patched `dompurify` pin (review by **2027-01-22**).
  2. Accept the CLI/dev-only `prisma@6.19.3` (`deepmerge-ts`, `effect`) and `vitest@3.2.7` (`tinypool`, `@vitest/mocker`) findings, which are excluded from the `Dockerfile.api` `runner` runtime image and unreachable from production request handlers.
  3. Commit/push and run the **SkillSwap Docker Verification** GitHub Actions workflow to confirm the updated `migrator` / `runner` container separation passes end-to-end.
