-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('STUDENT', 'MODERATOR');

-- CreateEnum
CREATE TYPE "SkillExchangeStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'COUNTER_PROPOSED', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "MilestoneStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ReportTargetType" AS ENUM ('PROFILE', 'MESSAGE', 'RESOURCE', 'STUDY_ROOM');

-- CreateEnum
CREATE TYPE "ReportCategory" AS ENUM ('HARASSMENT', 'SPAM', 'IMPERSONATION', 'INAPPROPRIATE_CONTENT', 'PRIVACY', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('PENDING', 'IN_REVIEW', 'RESOLVED', 'DISMISSED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'SKILL_EXCHANGE_RECEIVED';
ALTER TYPE "NotificationType" ADD VALUE 'SKILL_EXCHANGE_ACCEPTED';
ALTER TYPE "NotificationType" ADD VALUE 'SKILL_EXCHANGE_DECLINED';
ALTER TYPE "NotificationType" ADD VALUE 'SKILL_EXCHANGE_COUNTER_PROPOSED';
ALTER TYPE "NotificationType" ADD VALUE 'SKILL_EXCHANGE_CANCELLED';

-- AlterTable
ALTER TABLE "user_preferences" ADD COLUMN     "discoverable" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "preferred_session_minutes" INTEGER NOT NULL DEFAULT 60,
ADD COLUMN     "show_online_status" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "timezone" TEXT NOT NULL DEFAULT 'UTC';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "role" "UserRole" NOT NULL DEFAULT 'STUDENT';

-- CreateTable
CREATE TABLE "skill_exchanges" (
    "id" TEXT NOT NULL,
    "proposer_id" TEXT NOT NULL,
    "recipient_id" TEXT NOT NULL,
    "offered_skill_id" TEXT NOT NULL,
    "requested_skill_id" TEXT NOT NULL,
    "objectives" TEXT NOT NULL,
    "proposed_start_time" TIMESTAMP(3) NOT NULL,
    "duration_minutes" INTEGER NOT NULL DEFAULT 60,
    "notes" TEXT,
    "status" "SkillExchangeStatus" NOT NULL DEFAULT 'PENDING',
    "counter_start_time" TIMESTAMP(3),
    "counter_duration_minutes" INTEGER,
    "counterNotes" TEXT,
    "linked_session_id" TEXT,
    "responded_by_id" TEXT,
    "responded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "skill_exchanges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "availability_slots" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "day_of_week" INTEGER NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "availability_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_milestones" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "learning_goal_id" TEXT,
    "skill_id" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "MilestoneStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learning_milestones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_outcomes" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "topics_covered" TEXT NOT NULL,
    "completed_objectives" TEXT,
    "unfinished_objectives" TEXT,
    "reflection" TEXT,
    "next_steps" TEXT,
    "private_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "session_outcomes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_feedback" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "reviewer_id" TEXT NOT NULL,
    "reviewee_id" TEXT NOT NULL,
    "clarity_rating" INTEGER NOT NULL,
    "preparation_rating" INTEGER NOT NULL,
    "communication_rating" INTEGER NOT NULL,
    "collaboration_rating" INTEGER NOT NULL,
    "overall_rating" INTEGER NOT NULL,
    "comment" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "session_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" TEXT NOT NULL,
    "reporter_id" TEXT NOT NULL,
    "target_type" "ReportTargetType" NOT NULL,
    "target_id" TEXT NOT NULL,
    "category" "ReportCategory" NOT NULL,
    "description" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'PENDING',
    "reviewer_id" TEXT,
    "resolution_notes" TEXT,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "skill_exchanges_linked_session_id_key" ON "skill_exchanges"("linked_session_id");

-- CreateIndex
CREATE INDEX "skill_exchanges_proposer_id_idx" ON "skill_exchanges"("proposer_id");

-- CreateIndex
CREATE INDEX "skill_exchanges_recipient_id_idx" ON "skill_exchanges"("recipient_id");

-- CreateIndex
CREATE INDEX "skill_exchanges_status_idx" ON "skill_exchanges"("status");

-- CreateIndex
CREATE INDEX "availability_slots_user_id_day_of_week_idx" ON "availability_slots"("user_id", "day_of_week");

-- CreateIndex
CREATE INDEX "learning_milestones_user_id_status_idx" ON "learning_milestones"("user_id", "status");

-- CreateIndex
CREATE INDEX "learning_milestones_learning_goal_id_idx" ON "learning_milestones"("learning_goal_id");

-- CreateIndex
CREATE INDEX "session_outcomes_user_id_created_at_idx" ON "session_outcomes"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "session_outcomes_session_id_user_id_key" ON "session_outcomes"("session_id", "user_id");

-- CreateIndex
CREATE INDEX "session_feedback_reviewee_id_idx" ON "session_feedback"("reviewee_id");

-- CreateIndex
CREATE UNIQUE INDEX "session_feedback_session_id_reviewer_id_reviewee_id_key" ON "session_feedback"("session_id", "reviewer_id", "reviewee_id");

-- CreateIndex
CREATE INDEX "reports_status_created_at_idx" ON "reports"("status", "created_at");

-- CreateIndex
CREATE INDEX "reports_target_type_target_id_idx" ON "reports"("target_type", "target_id");

-- CreateIndex
CREATE UNIQUE INDEX "reports_reporter_id_target_type_target_id_key" ON "reports"("reporter_id", "target_type", "target_id");

-- AddForeignKey
ALTER TABLE "skill_exchanges" ADD CONSTRAINT "skill_exchanges_proposer_id_fkey" FOREIGN KEY ("proposer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skill_exchanges" ADD CONSTRAINT "skill_exchanges_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skill_exchanges" ADD CONSTRAINT "skill_exchanges_offered_skill_id_fkey" FOREIGN KEY ("offered_skill_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skill_exchanges" ADD CONSTRAINT "skill_exchanges_requested_skill_id_fkey" FOREIGN KEY ("requested_skill_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skill_exchanges" ADD CONSTRAINT "skill_exchanges_linked_session_id_fkey" FOREIGN KEY ("linked_session_id") REFERENCES "learning_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "availability_slots" ADD CONSTRAINT "availability_slots_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_milestones" ADD CONSTRAINT "learning_milestones_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_milestones" ADD CONSTRAINT "learning_milestones_learning_goal_id_fkey" FOREIGN KEY ("learning_goal_id") REFERENCES "user_learning_goals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_milestones" ADD CONSTRAINT "learning_milestones_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_outcomes" ADD CONSTRAINT "session_outcomes_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "learning_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_outcomes" ADD CONSTRAINT "session_outcomes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_feedback" ADD CONSTRAINT "session_feedback_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "learning_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_feedback" ADD CONSTRAINT "session_feedback_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_feedback" ADD CONSTRAINT "session_feedback_reviewee_id_fkey" FOREIGN KEY ("reviewee_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

