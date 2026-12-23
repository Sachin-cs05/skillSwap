# Backblaze B2 Cloud Storage Integration Guide

## 1. Storage Architecture

SkillSwap uses a provider-agnostic `StorageProvider` interface ([storage.types.ts](file:///d:/Sachin%20Drive/Projects/SkillSwap/apps/api/src/services/storage/storage.types.ts)) managed by [storage.service.ts](file:///d:/Sachin%20Drive/Projects/SkillSwap/apps/api/src/services/storage.service.ts), supporting three backends:

- `local` — [local.provider.ts](file:///d:/Sachin%20Drive/Projects/SkillSwap/apps/api/src/services/storage/local.provider.ts) (development/testing or ephemeral container disk)
- `r2` — [r2.provider.ts](file:///d:/Sachin%20Drive/Projects/SkillSwap/apps/api/src/services/storage/r2.provider.ts) (Cloudflare R2 S3-compatible API)
- `b2` — [b2.provider.ts](file:///d:/Sachin%20Drive/Projects/SkillSwap/apps/api/src/services/storage/b2.provider.ts) (Backblaze B2 S3-compatible API)

### Backblaze B2 S3 Compatibility Details
`B2StorageProvider` configures `@aws-sdk/client-s3` with:
- `forcePathStyle: true` — required by Backblaze B2 S3-compatible endpoints and mixed-case bucket names (e.g. `skillSwap-storage-test`).
- `requestChecksumCalculation: 'WHEN_REQUIRED'` and `responseChecksumValidation: 'WHEN_REQUIRED'` — prevents AWS SDK v3 default CRC32 checksum headers from triggering `InvalidArgument` / unsupported-header errors on B2.
- `maxAttempts: 3` — bounded exponential-backoff retries for transient network/5xx errors.
- HTTPS-only `B2_ENDPOINT` validation at both Zod startup config (`env.ts`) and provider construction.
- `deleteAllVersions(fileKey)` — uses `ListObjectVersionsCommand` + `DeleteObjectsCommand` to purge all versions and delete markers for an exact object key (used for test cleanup in versioned B2 buckets).

`storageService.isCloudStorage()` returns `true` for both `r2` and `b2`, enabling short-lived (max `300s`) presigned download URLs when `?format=json` or `?redirect=true` is requested by an authorized user, while default downloads stream through `/api/resources/:resourceId/download`.

---

## 2. Environment Variable Configuration

Set the following backend-only environment variables (never expose via `VITE_*` variables):

```env
STORAGE_PROVIDER=b2
B2_ENDPOINT=https://s3.us-east-005.backblazeb2.com
B2_REGION=us-east-005
B2_BUCKET_NAME=skillSwap-storage-test
B2_ACCESS_KEY_ID=<your_b2_key_id>
B2_SECRET_ACCESS_KEY=<your_b2_application_key>
```

- Validated in [env.ts](file:///d:/Sachin%20Drive/Projects/SkillSwap/apps/api/src/config/env.ts).
- If `STORAGE_PROVIDER=b2` is set with missing credentials, a missing bucket/region, or a non-HTTPS/invalid `B2_ENDPOINT`, SkillSwap fails fast on startup and **never** silently falls back to `local` or `r2`.
- Templates are provided in [.env.example](file:///d:/Sachin%20Drive/Projects/SkillSwap/.env.example) and [docker-compose.yml](file:///d:/Sachin%20Drive/Projects/SkillSwap/docker-compose.yml).

---

## 3. Private Bucket & Restricted Application Key Setup

1. **Private Bucket**:
   - Bucket Name: `skillSwap-storage-test`
   - Privacy: **Private** (never set to Public; all access is authenticated and authorized by SkillSwap or short-lived `<= 300s` presigned URLs).
   - Default Encryption: **Enabled** (SSE-B2).
   - Object Lock: **Disabled**.
2. **Restricted Application Key**:
   - Create a dedicated Backblaze B2 Application Key scoped **only** to `skillSwap-storage-test` (do not use the Master Application Key).
   - Grant minimum required capabilities: `listFiles`, `readFiles`, `writeFiles`, `deleteFiles`.
   - Map `keyID` → `B2_ACCESS_KEY_ID` and `applicationKey` → `B2_SECRET_ACCESS_KEY`.

---

## 4. Testing Commands

### Unit & Regression Tests (Mocked S3Client + API Authorization)
```bash
npm test --workspace=@skillswap/api -- tests/storage_b2.test.ts
```

### Live Backblaze B2 Integration Test (Environment-Gated)
Ensure `NODE_ENV` is not `production`, configure test credentials in your shell (do not commit them), and run:

```powershell
# PowerShell
$env:B2_INTEGRATION_TESTS="true"
$env:B2_TEST_BUCKET="skillSwap-storage-test"
$env:B2_ENDPOINT="https://s3.us-east-005.backblazeb2.com"
$env:B2_REGION="us-east-005"
$env:B2_ACCESS_KEY_ID="<your_test_key_id>"
$env:B2_SECRET_ACCESS_KEY="<your_test_application_key>"
npm test --workspace=@skillswap/api -- tests/storage_integration_b2.test.ts
```

The live integration suite uploads a synthetic UUID-keyed text file, verifies `exists`, `getMetadata`, `download` SHA-256 integrity, `300s` presigned URL fetch, and cleans up all created versions and delete markers via `deleteAllVersions(testKey)` in `afterAll`.

---

## 5. Deployment Configuration & Migration Limitations

- **Docker Compose**: [docker-compose.yml](file:///d:/Sachin%20Drive/Projects/SkillSwap/docker-compose.yml) forwards `STORAGE_PROVIDER`, `B2_ENDPOINT`, `B2_REGION`, `B2_BUCKET_NAME`, `B2_ACCESS_KEY_ID`, and `B2_SECRET_ACCESS_KEY` to the `api` container.
- **Provider Switching Limitation**: `LearningResource.fileKey` stores the UUID object key without a per-row `storageProvider` column. Switching `STORAGE_PROVIDER` from `local` or `r2` to `b2` does not automatically migrate existing objects. Existing `local` files should be inventoried/migrated intentionally using `npm run storage:migrate:dry-run` before switching providers in production, or objects between R2 and B2 should be synced out-of-band before cutover.

---

## 6. Credential Rotation

1. Create a new restricted Application Key in Backblaze B2 scoped to `skillSwap-storage-test`.
2. Update `B2_ACCESS_KEY_ID` and `B2_SECRET_ACCESS_KEY` in the deployment environment / secret manager and restart the API service.
3. Verify `/api/health/ready` and a test resource upload/download.
4. Revoke the previous Application Key in Backblaze B2.

---

## 7. Verification Results

### Static Checks & Regression Suite
- `npm run prisma:validate` & `npm run prisma:generate`: **Passed** (`Prisma Client v6.19.3`)
- `npm run typecheck`: **Passed** (`0` errors across `shared`, `api`, `web`)
- `npm run lint`: **Passed** (`0` errors, `0` production source warnings, `635` test warnings)
- `npm test` (default un-gated run): **Passed** — **412 passed, 2 environment-gated skipped**
  - `@skillswap/api`: `34` passed, `2` skipped test files (`399` passed, `2` skipped tests — `storage_integration_r2.test.ts` and `storage_integration_b2.test.ts`)
  - `@skillswap/web`: `3` passed test files (`13` passed tests)
- `npm run build`: **Passed** (`@skillswap/shared`, `@skillswap/api`, `@skillswap/web`)

### Live Backblaze B2 Integration Test (`tests/storage_integration_b2.test.ts`)
- **Status**: **Passed (`4/4` tests passed in `10.72s`)** against private bucket `skillSwap-storage-test` (`us-east-005`)
  - Upload and metadata verification: **Passed**
  - SHA-256 download integrity: **Passed**
  - 300-second presigned URL verification: **Passed**
  - Test object deletion and B2 version/delete-marker cleanup: **Passed**
- **Cutover Status**: The Backblaze B2 storage provider integration is verified, but **production cutover (`STORAGE_PROVIDER=b2` in production) and existing user file migration have not been performed**.
