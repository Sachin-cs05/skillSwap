# SkillSwap Phase 7 — Advanced Academic Collaboration Features

## 1. Structured Skill Exchange Architecture

SkillSwap's structured skill exchange system builds directly on the existing `Skill`, `Friendship`, `LearningSession`, and `Notification` models:
- A connected, email-verified student (`proposer`) proposes exchanging an offered `Skill` for a requested `Skill` with a connected partner (`recipient`), specifying learning objectives, a future `proposedStartTime`, and `durationMinutes`.
- Accepting an exchange executes an atomic `prisma.$transaction(..., { maxWait: 10000, timeout: 15000 })` that revalidates scheduling conflicts for both participants, creates a `LearningSession` (`status: 'ACCEPTED'`) with both participants pre-accepted, and links `SkillExchange.linkedSessionId`.
- Completing the linked `LearningSession` (`completeSession()`) automatically transitions the linked `SkillExchange` to `COMPLETED`.

## 2. Exchange State Machine

Valid `SkillExchangeStatus` states: `PENDING`, `ACCEPTED`, `DECLINED`, `COUNTER_PROPOSED`, `CANCELLED`, `COMPLETED`.
- `PENDING` → `ACCEPTED` (recipient only), `DECLINED` (recipient only), `COUNTER_PROPOSED` (recipient only), `CANCELLED` (proposer only).
- `COUNTER_PROPOSED` → `ACCEPTED` (non-responding party only), `DECLINED` (non-responding party only), `COUNTER_PROPOSED` (non-responding party only), `CANCELLED` (proposer only).
- `ACCEPTED` → `CANCELLED` (either participant; cancels linked `LearningSession`), `COMPLETED` (via linked session completion).
- Repeated `accept` calls on an already `ACCEPTED` exchange with `linkedSessionId` are idempotent and return the existing exchange without creating duplicate sessions.

## 3. Availability Data Model

- `AvailabilitySlot` stores recurring weekly windows (`dayOfWeek` 0–6, `startTime` `"HH:mm"`, `endTime` `"HH:mm"`, `isEnabled`).
- `UserPreference` stores `timezone` (IANA timezone string, default `'UTC'`) and `preferredSessionMinutes` (15–240, default `60`).
- Same-day overlapping active windows and identical start/end times are rejected at validation/service level. Midnight-crossing intervals (`endTime < startTime`) roll into the next calendar day.

## 4. Availability Matching Algorithm

1. Fetch both users' enabled `AvailabilitySlot`s and `timezone`s (`computeAvailabilityOverlap()`).
2. If either user has zero enabled slots, return `status: 'UNKNOWN'` (`"Availability not yet configured by both students"`).
3. Expand recurring weekly slots over the bounded horizon (`horizonDays`, default 7, max 14) into UTC `[startMs, endMs)` intervals using `Intl.DateTimeFormat` offset resolution (handling cross-timezone conversion, DST transitions, and midnight-crossing windows).
4. Intersect both users' UTC intervals, subtract any `PENDING`/`ACCEPTED` `LearningSession`s for either user, and filter intervals meeting `minDurationMinutes`.
5. Return `AVAILABLE` (with `commonWindowsCount`, `summaryLabel`, and up to 8 `suggestedSlots`) or `NO_OVERLAP`.
- Skill-matching weights (`DEFAULT_MATCHING_WEIGHTS`: 50/25/15/10) remain unchanged; availability is surfaced transparently alongside match explanations.

## 5. Scheduling Integration

- `SkillExchangeModal` queries `GET /api/availability/overlap/:targetUserId` and displays clickable common time windows to prefill proposals.
- `acceptSkillExchange()` revalidates `LearningSession` overlaps inside the database transaction before creating the linked session, preventing concurrent scheduling conflicts.

## 6. Learning Progress Calculation

- `LearningMilestone` tracks concrete student milestones (`NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`) optionally linked to `UserLearningGoal` and `Skill`.
- `progressPercent = totalMilestones > 0 ? Math.round((completedMilestones / totalMilestones) * 100) : 0`.
- Progress is never fabricated from hours spent or session counts alone.

## 7. Peer Feedback Policy

- `SessionOutcome` (unique per `(sessionId, userId)`) and `SessionFeedback` (unique per `(sessionId, reviewerId, revieweeId)`) are strictly gated to `COMPLETED` sessions and active (`ACCEPTED`/`ORGANIZER`) participants.
- Self-review, non-participant access, duplicate feedback, and pre-completion submissions are rejected server-side.
- Feedback is participant-private (`reviewerId === userId || revieweeId === userId`); no public popularity rankings exist.

## 8. Reporting and Moderation Architecture

- `Report` supports `PROFILE`, `MESSAGE`, `RESOURCE`, and `STUDY_ROOM` targets across `HARASSMENT`, `SPAM`, `IMPERSONATION`, `INAPPROPRIATE_CONTENT`, `PRIVACY`, and `OTHER`.
- `assertReporterCanAccessTarget()` verifies the reporter has legitimate access to the target (preventing arbitrary reporting of inaccessible private resources). Unique constraint `(reporterId, targetType, targetId)` prevents duplicate reports.
- Reports never auto-suspend users. Moderation endpoints (`/api/trust/moderation/reports*`) enforce `User.role === 'MODERATOR'` server-side (`assertModerator()`).

## 9. Privacy and Blocking Policy

- `UserPreference.discoverable` (`boolean`, default `true`) excludes opted-out students from `getRecommendedPartners()` in `discovery.service.ts`.
- `UserPreference.showOnlineStatus` (`boolean`, default `true`) suppresses online presence broadcasts in `socket/index.ts`.
- Existing `UserBlock` restrictions are enforced across skill exchanges (`createSkillExchange`, `acceptSkillExchange`) and availability overlap checks (`computeAvailabilityOverlap`).

## 10. Account Deletion Strategy

- `POST /api/trust/account/delete` requires both explicit `confirmation: "DELETE"` and current password verification (`verifyPassword(user.passwordHash, password)`).
- Upon verification, `disconnectUserSockets(userId)` terminates active real-time connections, and a `prisma.$transaction` deletes `RefreshSession`s and the `User` record (cascading personal profile, preferences, availability, milestones, outcomes, and tokens while leaving unrelated users' records intact).

## 11. API Documentation

- **Skill Exchanges (`/api/skill-exchanges`):** `GET /`, `POST /`, `GET /:exchangeId`, `POST /:exchangeId/accept`, `POST /:exchangeId/decline`, `POST /:exchangeId/counter-propose`, `POST /:exchangeId/cancel`.
- **Availability (`/api/availability`):** `GET /me`, `PUT /me`, `GET /overlap/:targetUserId`.
- **Progress & Feedback (`/api/progress`):** `GET /summary`, `POST /milestones`, `PATCH /milestones/:milestoneId`, `DELETE /milestones/:milestoneId`, `GET /sessions/:sessionId/outcomes`, `PUT /sessions/:sessionId/outcomes`, `GET /sessions/:sessionId/feedback`, `POST /sessions/:sessionId/feedback`.
- **Trust, Privacy & Moderation (`/api/trust`):** `POST /reports`, `GET /reports/me`, `GET /moderation/reports`, `PATCH /moderation/reports/:reportId`, `GET /privacy`, `PUT /privacy`, `POST /account/delete`.

## 12. Database Relationships

Incremental schema additions (`prisma/schema.prisma` + `prisma/migrations/20261222_phase7_advanced_features/migration.sql`):
- `User.role` (`UserRole`), `UserPreference.{timezone, preferredSessionMinutes, discoverable, showOnlineStatus}`
- `SkillExchange` → `User` (`proposer`, `recipient`), `Skill` (`offeredSkill`, `requestedSkill`), `LearningSession?` (`linkedSession`)
- `AvailabilitySlot` → `User`
- `LearningMilestone` → `User`, `UserLearningGoal?`, `Skill?`
- `SessionOutcome` → `LearningSession`, `User`
- `SessionFeedback` → `LearningSession`, `User` (`reviewer`, `reviewee`)
- `Report` → `User` (`reporter`, `reviewer?`)

## 13. Security Considerations

- All Phase 7 endpoints require `requireAuth` (and `requireVerifiedEmail` for social/collaborative operations) and cookie CSRF origin checks.
- Moderation endpoints verify `User.role === 'MODERATOR'` from PostgreSQL on every request.
- Account deletion requires current password verification and revokes sessions/sockets.

## 14. Known Limitations

- Prisma historical migration `20261023_init_phase3_connections_and_matching` fails shadow-DB replay (`type "PreferredLearningMode" already exists`), so Phase 7 schema changes were generated via `prisma migrate diff` and applied via `prisma db push`.
- Moderator role assignment is controlled at the database level (`User.role = 'MODERATOR'`); no self-service role elevation exists.
