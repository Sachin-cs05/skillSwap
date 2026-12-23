# SkillSwap — Production Deployment Guide

**Project:** SkillSwap (`Learn together. Grow together.`)  
**Target Stack:** Vercel (Frontend) · Render Docker (Backend API) · Neon PostgreSQL (Database) · Prisma ORM · Backblaze B2 (Object Storage) · Metered (WebRTC TURN) · Resend (Email)

---

## 1. Final Production Architecture

```text
Browser (HTTPS)
  ├── Static SPA + Lazy Monaco Editor ──▶ Vercel (https://<your-app>.vercel.app)
  │
  └── REST API + Socket.IO (WSS) ───────▶ Render Docker (https://<your-api>.onrender.com)
                                            ├── Neon PostgreSQL (SSL / Pooled)
                                            ├── Backblaze B2 (Private S3-Compatible Bucket)
                                            ├── Resend (Transactional Email API)
                                            └── Metered TURN (Authenticated /api/calls/config)
```

---

## 2. Complete Environment Variable Matrix

### A. Backend Production Variables (Render)

| Variable | Required | Example / Default | Purpose |
|---|---|---|---|
| `NODE_ENV` | Yes | `production` | Enables strict secret/origin validation and `Secure; SameSite=None` cookies |
| `APP_ENV` | No | `production` | Deployment environment label |
| `PORT` | Render-set | `10000` (Render auto) | Express HTTP/Socket.IO listen port (`0.0.0.0:${PORT}`) |
| `DATABASE_URL` | Yes | `postgresql://<user>:<pass>@<neon-pooler-host>/<db>?sslmode=require` | Neon PostgreSQL connection string (pooled URL for runtime) |
| `WEB_ORIGIN` | Yes | `https://<your-app>.vercel.app` | Comma-separated allowed CORS & CSRF origins (HTTPS required) |
| `APP_BASE_URL` | Yes | `https://<your-app>.vercel.app` | Base URL for email verification & password-reset links |
| `JWT_ACCESS_SECRET` | Yes | `<32+ char random hex>` | Distinct HS256 signing secret (`openssl rand -hex 32`) |
| `JWT_REFRESH_SECRET` | Yes | `<32+ char random hex>` | Distinct refresh token signing secret |
| `COOKIE_SECRET` | Yes | `<32+ char random hex>` | Distinct cookie signing secret |
| `EMAIL_PROVIDER` | Yes | `brevo` (or `resend`) | Email transport (`brevo` \| `resend` \| `smtp` \| `development`) |
| `BREVO_API_KEY` | Yes (if `brevo`) | `xkeysib-...` | Brevo transactional email API key |
| `RESEND_API_KEY` | Yes (if `resend`) | `re_...` | Resend API key |
| `EMAIL_FROM` | Yes | `SkillSwap <verified-sender@gmail.com>` | Verified sender address (`Name <email>`) |
| `STORAGE_PROVIDER` | Yes | `b2` | Object storage backend (`b2` \| `r2` \| `local`) |
| `B2_ENDPOINT` | Yes (if `b2`) | `https://s3.us-east-005.backblazeb2.com` | HTTPS Backblaze B2 S3 endpoint |
| `B2_REGION` | Yes (if `b2`) | `us-east-005` | Backblaze B2 region |
| `B2_BUCKET_NAME` | Yes (if `b2`) | `skillSwap-storage-test` (or prod bucket) | Private B2 bucket name |
| `B2_ACCESS_KEY_ID` | Yes (if `b2`) | `<restricted-b2-key-id>` | Restricted B2 application key ID |
| `B2_SECRET_ACCESS_KEY` | Yes (if `b2`) | `<restricted-b2-secret>` | Restricted B2 application key |
| `STUN_SERVERS` | No | `stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302` | Comma-separated STUN URIs |
| `TURN_SERVER` | Recommended | `turns:<metered-host>:443` | Metered TURN/TURNS URI(s) |
| `TURN_USERNAME` | Recommended | `<metered-username>` | Metered TURN username (returned only to verified users) |
| `TURN_CREDENTIAL` | Recommended | `<metered-credential>` | Metered TURN credential |

### B. Frontend Production Variables (Vercel)

| Variable | Required | Example | Purpose |
|---|---|---|---|
| `VITE_API_BASE_URL` | Yes | `https://<your-api>.onrender.com/api` | Backend REST API base URL |
| `VITE_SOCKET_URL` | No | `https://<your-api>.onrender.com` | Optional Socket.IO origin override (defaults to `VITE_API_BASE_URL` origin) |

### C. Local Development Variables
- `NODE_ENV=development`, `PORT=5000`, `WEB_ORIGIN=http://localhost:5173`, `APP_BASE_URL=http://localhost:5173`, `DATABASE_URL=postgresql://...`, `EMAIL_PROVIDER=development`, `STORAGE_PROVIDER=local`, `VITE_API_BASE_URL=http://localhost:5000/api`.

### D. Optional Runtime Variables
- `STORAGE_RECONCILIATION_ENABLED` (`true`), `STORAGE_RECONCILIATION_INTERVAL_MS` (`60000`), `STORAGE_RECONCILIATION_PERSISTENT_DISK_PATH`, `LOCAL_UPLOADS_DIR`, `LEGACY_UPLOADS_DIR`, `MAX_ROOM_MEDIA_PARTICIPANTS` (`6`), `ALLOW_LOCAL_HTTP_PRODUCTION` (`false` — local Docker smoke tests only), `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`.

### E. Test-Only Variables (Never Set in Production)
- `B2_INTEGRATION_TESTS`, `B2_TEST_BUCKET`, `STORAGE_INTEGRATION_TESTS`, `STORAGE_TEST_BUCKET`, `BREVO_INTEGRATION_TESTS`, `BREVO_TEST_RECIPIENT`.

---

## 3. Render Backend Configuration (Docker)

Use Docker deployment so [Dockerfile.api](file:///d:/Sachin%20Drive/Projects/SkillSwap/Dockerfile.api) preserves the hardened `runner` stage (`node:22-alpine`, non-root `node` user, `@prisma/client` + `.prisma/client` + `yjs` + `@node-rs/argon2`, and zero `prisma` CLI / `vitest` / `monaco-editor` packages).

- **Service Name:** `skillswap-api`
- **Runtime:** `Docker`
- **Branch:** `main`
- **Root Directory:** `.` *(repository root)*
- **Dockerfile Path:** `./Dockerfile.api`
- **Docker Build Context Directory:** `.`
- **Docker Command:** *(leave blank — uses `ENTRYPOINT ["dumb-init", "--"]` and `CMD ["node", "apps/api/dist/server.js"]`)*
- **Health Check Path:** `/api/health/ready`
- **Recommended Node.js Version:** `22` (pinned by `FROM node:22-alpine` in `Dockerfile.api`)
- **Port Binding:** Server binds to `0.0.0.0:${PORT}` (`env.PORT`), and `Dockerfile.api` `HEALTHCHECK` dynamically reads `process.env.PORT || 5000`.

---

## 4. Vercel Frontend Configuration

Configured in [vercel.json](file:///d:/Sachin%20Drive/Projects/SkillSwap/vercel.json) and matching Vercel Project Settings:

- **Project Name:** `skillswap-web`
- **Framework Preset:** `Vite`
- **Root Directory:** `.` *(repository root)*
- **Install Command:** `npm ci`
- **Build Command:** `npm run build:shared && npm run build:web`
- **Output Directory:** `apps/web/dist`
- **Node.js Version:** `22.x`
- **SPA Routing & Service Worker:** `vercel.json` rewrites `/(.*)` → `/index.html` and sets `Cache-Control: no-cache, no-store, must-revalidate` on `/sw.js`.
- **Monaco Editor:** Bundled locally with Vite `?worker` chunks (`vendor-editor` lazy-loaded on `/code/:id` and `/workspace` only).

---

## 5. Safe Neon PostgreSQL & Prisma Migration Strategy

The `runner` Docker image intentionally omits the `prisma` CLI. **Never** run `prisma migrate reset`, `prisma db push --accept-data-loss`, or reinstall `prisma` CLI in the API runtime.

1. Use Neon's **direct** (non-pooler) connection string (`-pooler` removed, `?sslmode=require`) for migrations, and the **pooled** connection string for `DATABASE_URL` in Render runtime.
2. Execute migrations **before** switching Render traffic, from a CI job (`migrator` stage / GitHub Actions) or an authorized operator workstation:
   ```bash
   # On a brand-new empty Neon database:
   DATABASE_URL="postgresql://<user>:<pass>@<neon-direct-host>/<db>?sslmode=require" npx prisma migrate deploy
   DATABASE_URL="postgresql://<user>:<pass>@<neon-direct-host>/<db>?sslmode=require" npx prisma migrate status
   ```
   *(If adopting a pre-existing Neon DB previously provisioned via `db push`, first run `npx prisma migrate resolve --applied "20261222_000000_peerlume_baseline"` — see [database-migration-guide.md](file:///d:/Sachin%20Drive/Projects/SkillSwap/docs/database-migration-guide.md).)*
3. **Render Free vs. Paid**:
   - **Render Free:** No Pre-Deploy Command or SSH shell — run `prisma migrate deploy` from CI or a trusted workstation against the Neon direct URL before deploying/restarting Render. Note that Render Free spins down after inactivity (cold starts ~30–50s).
   - **Render Paid (Starter+):** Can run `npx prisma migrate deploy` via a dedicated migration job (`target: migrator` in `Dockerfile.api`) or CI deploy hook prior to rolling the `runner` service.

---

## 6. Cross-Site Authentication & Browser Cookie Assessment

- `cookies.ts` sets `httpOnly: true`, `secure: true`, `sameSite: 'none'` in production; `app.ts` enables `trust proxy = 1`; `cors` and `csrfProtection` validate `WEB_ORIGIN`.
- **Important Cross-Domain Caveat:** When frontend (`*.vercel.app`) and backend (`*.onrender.com`) live on different eTLD+1 domains, **Safari (ITP), Brave, and strict third-party-cookie-blocking browsers block `SameSite=None` cookies**.
- **Recommended Production Mitigation (No Security Weakening):** Attach custom subdomains under the same apex domain (e.g., `app.yourdomain.com` on Vercel + `api.yourdomain.com` on Render) so cookies become **same-site**, or proxy `/api/*` via Vercel rewrites to Render while keeping `VITE_SOCKET_URL=https://api.yourdomain.com`.

---

## 7. External Services Readiness

- **Backblaze B2:** Private bucket, SSE-B2 encryption enabled, Object Lock disabled, restricted Application Key (`listFiles`, `readFiles`, `writeFiles`, `deleteFiles` scoped to the bucket), `https://` endpoint, `forcePathStyle: true`, `300s` presigned URLs. Fails fast if misconfigured (no silent fallback to `local`).
- **Metered TURN:** `turns:` over TLS configured backend-only; `/api/calls/config` requires `requireAuth` + `requireVerifiedEmail`.
- **Resend:** Configure verified domain sender in `EMAIL_FROM` (`SkillSwap <noreply@yourdomain.com>`) and set `APP_BASE_URL` to the production Vercel URL.
- **Neon PostgreSQL:** Require `?sslmode=require`.

---

## 8. Deployment Order & Smoke Test Checklist

1. Provision Neon PostgreSQL database → run `npx prisma migrate deploy` + `npx prisma migrate status` against direct URL.
2. Configure Backblaze B2 private bucket + restricted key, Resend verified sender, and Metered TURN credentials.
3. Deploy Render Docker service (`skillswap-api`) with all Backend Production Variables → verify `GET https://<render-url>/api/health/ready` returns `200` (`database.status: "connected"`).
4. Deploy Vercel project (`skillswap-web`) with `VITE_API_BASE_URL=https://<render-url>/api` → verify `/` loads `"SkillSwap — Learn together. Grow together."`, direct visit/refresh on `/login` and `/register` works, registration/verification email arrives via Resend, file upload/download works via B2, Socket.IO connects, and 1:1 WebRTC call fetches `/api/calls/config`.

### Troubleshooting & Rollback
- **CORS / CSRF 403:** Verify `WEB_ORIGIN` matches the exact `https://` Vercel origin (no trailing slash).
- **401 on Refresh in Safari:** Move frontend and backend under the same apex domain (`app.` / `api.`) to eliminate third-party cookie blocking.
- **Rollback:** Revert to the previous Render image/deploy and previous Vercel deployment; avoid destructive DB rollbacks.
