# Brevo Transactional Email Integration Guide

**Project:** SkillSwap (`Learn together. Grow together.`)  
**Provider:** Brevo Transactional Email REST API (`POST https://api.brevo.com/v3/smtp/email`)

---

## 1. Architecture & Compatibility

- Implemented in `BrevoEmailService` inside [email.service.ts](file:///d:/Sachin%20Drive/Projects/SkillSwap/apps/api/src/services/email.service.ts) using built-in Node.js `fetch` (no external SDK required; works on Node.js 22 LTS and inside the hardened `Dockerfile.api` `runner` container over outbound HTTPS without SMTP ports).
- Reuses `EmailService` and SkillSwap's existing HTML/text templates (`sendVerificationEmail`, `sendPasswordResetEmail`) for user registration, email verification, verification resend, forgot password, and password reset.
- Preserves existing `resend`, `smtp`, and `development` providers without altering their behavior.
- Bounded `20s` request timeout (`AbortSignal.timeout`), **no blind automatic retries** on ambiguous failed requests, **no silent fallback** to another provider, and sanitized error logging (API keys, `api-key` headers, tokens, and email bodies are never logged).

---

## 2. Environment Variables

Configure these backend-only variables on Render or in local `.env` (never expose via `VITE_*`):

```env
EMAIL_PROVIDER=brevo
BREVO_API_KEY=<your-brevo-transactional-api-key>
EMAIL_FROM="SkillSwap <your-verified-sender@gmail.com>"
```

- `EMAIL_FROM` is parsed into `{ name, email }` for Brevo's `sender` payload.
- When `EMAIL_PROVIDER=brevo`, startup validation in [env.ts](file:///d:/Sachin%20Drive/Projects/SkillSwap/apps/api/src/config/env.ts) requires a non-empty `BREVO_API_KEY` and a valid verified `EMAIL_FROM` email address (rejecting `@skillswap.local`). `RESEND_API_KEY` and `SMTP_*` are not required.

---

## 3. Brevo Free Tier, Deliverability & Key Rotation

- **Daily Quota:** Brevo Free plans are capped at **300 transactional emails per day**. Monitor usage in the Brevo dashboard during onboarding spikes.
- **Free Email Domain Senders (e.g., Gmail):** Using a verified Gmail sender works without purchasing a custom domain, but strict DMARC policies on `gmail.com` may cause some recipient providers to rewrite/flag `Via brevo` or route to Spam/Promotions until a custom domain with SPF/DKIM/DMARC is configured.
- **Key Scoping & Rotation:** Use a restricted Brevo API key with transactional email permission only. To rotate, generate a new key in Brevo, update `BREVO_API_KEY` in Render and restart the service, verify a registration/reset email, then revoke the old key.

---

## 4. Testing

### Unit & Regression Tests (Mocked `fetch`)
```bash
npm test --workspace=@skillswap/api -- tests/email_brevo.test.ts
```

### Optional Live Integration Test (Environment-Gated)
Requires explicit opt-in, a non-production `NODE_ENV`, and a developer-controlled recipient email. Sends only a synthetic verification email (zero real verification/reset tokens):

```powershell
$env:BREVO_INTEGRATION_TESTS="true"
$env:BREVO_TEST_RECIPIENT="your-controlled-test@gmail.com"
$env:BREVO_API_KEY="<your-brevo-api-key>"
$env:EMAIL_FROM="SkillSwap <your-verified-sender@gmail.com>"
npm test --workspace=@skillswap/api -- tests/email_integration_brevo.test.ts
```

> **Note:** A passing API response (`201 Created` with `messageId`) confirms **Brevo API acceptance**; confirm actual **mailbox delivery** by checking the target inbox/spam folder.
