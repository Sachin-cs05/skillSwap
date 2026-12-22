# PeerLume Final Dependency Security Audit (Phase 10)

## 1. Before-and-After Vulnerability Summary (`npm audit --omit=dev`)

| Metric | Phase 9 Baseline | Phase 10 Post-Remediation | Change |
|---|---:|---:|---:|
| Critical | 0 | 0 | 0 |
| High | 12 | 6 | -6 (-50%) |
| Moderate | 1 | 0 | -1 (-100%) |
| Low | 1 | 1 | 0 |
| **Total (`--omit=dev`)** | **14** | **7** | **-7 (-50%)** |

## 2. Remediations Applied (`npm audit fix`, non-breaking)

- **`ws` (`8.21.3 → 8.23.4`)**: Resolved `GHSA-37g9-w4hg-h9qr` (High — memory exhaustion DoS via unbounded automatic pong responses).
- **`engine.io` (`6.6.11 → 6.6.13`)**: Resolved `GHSA-v775-f652-7rv6` and `GHSA-c8pq-854x-25q2` (High — Socket.IO Engine.IO DoS via unhandled upgrade error / memory exhaustion).
- **`engine.io-client` (`6.6.7 → 6.6.9`)** and **`socket.io-adapter` (`2.5.8 → 2.5.9`)**: Resolved transitive `ws` dependency path.
- **`react-router` & `react-router-dom` (`7.18.4 → 7.18.8`)**: Resolved `GHSA-2rq8-3rm6-2w8f` and `GHSA-qhgm-jj2j-75wj` (High — SSR route-manifest DoS & prototype pollution).
- **`semver` (`7.8.5 → 7.8.6`, `6.3.1 → 6.3.2`)**: Resolved `GHSA-rfgr-cjwv-66j6` (Moderate — ReDoS in range parsing).
- **Dev/Build Tooling Also Patched**: `vite` (`6.4.5 → 6.4.6`, Critical dev-server RCE `GHSA-p4f5-76q4-ffq7`), `cross-spawn` (`7.0.6 → 7.1.2`), `minimatch`, `brace-expansion`, and `@typescript-eslint/*` (`8.72.0 → 8.77.0`).

## 3. Remaining Unresolved `--omit=dev` Findings (7 Total)

| Package | Severity | Path / Direct? | Advisory | Reachability & Mitigation in PeerLume | Release Blocker? |
|---|---|---|---|---|---|
| `zod` (`<4.6.6`) | High | Direct (`apps/api`) | `GHSA-mrhx-c7xc-m3w5` (memory exhaustion on oversized constrained collections) | Express `json({ limit: '1mb' })` + explicit Zod `.max()` array/string limits cap untrusted input size; upgrading to `zod@4.6.7` is semver-major across all validation schemas. | **No** (mitigated; schedule v4 migration post-RC) |
| `dompurify` (`<=3.4.18`) / `monaco-editor` (`0.56.x`) | High / Low | Transitive via `monaco-editor` (Direct in `apps/web`) | `GHSA-p98j-92pf-mc4p`, `GHSA-6688-9rhm-gjv2`, `GHSA-c6gr-qvv4-5v3f`, `GHSA-cg2g-xh64-v4q7`, `GHSA-mrv2-3pqr-j5jr`, `GHSA-qm7q-q8h9-jg8q`, `GHSA-hrxw-jjj6-2g2j` | PeerLume does not invoke `dompurify` directly or render untrusted HTML via `IN_PLACE`/`SAFE_FOR_TEMPLATES`; Monaco editor is lazy-loaded only on `/code/:id` and `/workspace`. Upgrade to `monaco-editor@0.58.0` is semver-major. | **No** (not reachable; schedule Monaco `0.58.x` upgrade post-RC) |
| `prisma`, `@prisma/config`, `deepmerge-ts`, `effect` | High | `prisma` (Direct) → `@prisma/config` → `deepmerge-ts` (`GHSA-ggr8-5vv4-36mx`), `effect` (`GHSA-7589-6fvf-x4pw`) | CLI/schema config parsing only | Never executed in Express/Socket.IO request paths on untrusted user input; upgrading `prisma` to `7.x/8.x` is a major breaking change. | **No** (CLI/build-time only) |

## 4. Post-Upgrade Regression Verification

After applying `npm audit fix`:
- `npm run typecheck`: Passed (`0` errors)
- `npm run lint`: Passed (`0` errors, `0` production source warnings, `630` test warnings)
- `npm test`: `@skillswap/api` **373 passed, 1 skipped**; `@skillswap/web` **13 passed** (**386 passed, 1 skipped**)
- `npm run build`: Passed across all workspaces (`vite v6.4.6`)

## 5. Required Owner Approvals
- Project-owner sign-off to accept deferred semver-major upgrades (`zod` v4, `monaco-editor@0.58.0`, `prisma` v7/v8) for a post-`1.0.0-rc.1` maintenance cycle.
