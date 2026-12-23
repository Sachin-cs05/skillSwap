# SkillSwap Database Migration Guide

## 1. Root Cause of Historical Migration Failures

Between October and December 2026, six initial migrations (`20261023_init_phase2_auth_and_profiles` through `20261023_init_phase7_study_rooms_and_ux`) were generated as cumulative schema snapshots rather than incremental deltas. Each snapshot repeated `CREATE TYPE "PreferredLearningMode"` and previously created tables/indexes, causing `npx prisma migrate deploy` on an empty PostgreSQL database to fail at `20261023_init_phase3_connections_and_matching` with `type "PreferredLearningMode" already exists`.

Additionally, Phase 7 schema additions were applied to the remote Neon development database via `prisma db push`, leaving `20261222_phase7_advanced_features` in a failed state in `_prisma_migrations` despite zero schema drift against `prisma/schema.prisma` (verified via `npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code` returning `No difference detected.`).

## 2. Clean Baseline Migration (`20261222_000000_peerlume_baseline`)

In Phase 11, the broken cumulative snapshots were consolidated into a single clean baseline migration at [prisma/migrations/20261222_000000_peerlume_baseline/migration.sql](file:///d:/Sachin%20Drive/Projects/SkillSwap/prisma/migrations/20261222_000000_peerlume_baseline/migration.sql), generated directly from `prisma/schema.prisma` using `npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script`:
- **25** unique PostgreSQL `ENUM` types
- **37** unique tables
- **83** unique indexes and foreign-key constraints

## 3. Fresh Database Provisioning

For any new/empty PostgreSQL database (local Docker, CI, or fresh staging/production):

```bash
npm run prisma:validate
npm run prisma:generate
npx prisma migrate deploy
npx prisma migrate status
```

`.github/workflows/ci.yml` executes `npx prisma migrate deploy` twice (to verify idempotency) followed by `npx prisma migrate status` against an empty `postgres:16-alpine` service.

## 4. Existing Database Adoption (Operator-Approved)

For an existing database previously provisioned with `prisma db push` (such as the shared Neon `neondb` instance) where data must be preserved:

1. **Take a backup/snapshot first** (Neon branch/snapshot or `pg_dump --format=custom`).
2. **Verify zero schema drift** before touching `_prisma_migrations`:
   ```bash
   npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code
   ```
3. **Clear historical failed/cumulative rows in `_prisma_migrations` (operator-approved only)** and baseline the consolidated migration:
   ```bash
   npx prisma migrate resolve --applied "20261222_000000_peerlume_baseline"
   npx prisma migrate status
   ```

> **Important**: Never run `npx prisma migrate reset` or `npx prisma db push --accept-data-loss` on staging or production databases.

## 5. Backup, Restore & Rollback Procedure

- **Backup**: Enable automated daily PostgreSQL snapshots / Point-in-Time Recovery (PITR) on Neon or managed PostgreSQL before every release.
- **Migration Rollback**: Prisma migrations are forward-only SQL scripts. If a future migration fails or requires rollback, restore the pre-migration database snapshot or apply an explicit compensating forward migration SQL script.
- **Local Limitation**: `psql` and `docker` were unavailable on the local Windows verification host, so live `prisma migrate deploy` execution against an empty PostgreSQL instance is verified via `.github/workflows/ci.yml` rather than locally.
