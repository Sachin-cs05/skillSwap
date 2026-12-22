import { prisma } from '../config/prisma.js';
import type { LearningMilestone, SessionFeedback, SessionOutcome } from '@prisma/client';
import { AppError } from '../middleware/errorHandler.js';
import { HTTP_STATUS } from '@skillswap/shared';
import type {
  LearningMilestoneDto,
  CreateMilestoneInput,
  UpdateMilestoneInput,
  MilestoneStatus,
  SessionOutcomeDto,
  UpsertSessionOutcomeInput,
  SessionFeedbackDto,
  SubmitSessionFeedbackInput,
  LearningProgressSummaryDto,
} from '@skillswap/shared';

interface MilestoneRecord extends LearningMilestone {
  skill?: { name: string } | null;
}

function formatMilestone(m: MilestoneRecord): LearningMilestoneDto {
  return {
    id: m.id,
    userId: m.userId,
    learningGoalId: m.learningGoalId || null,
    skillId: m.skillId || null,
    skillName: m.skill?.name || null,
    title: m.title,
    description: m.description || null,
    status: m.status as MilestoneStatus,
    completedAt: m.completedAt ? m.completedAt.toISOString() : null,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
  };
}

function formatOutcome(o: SessionOutcome): SessionOutcomeDto {
  return {
    id: o.id,
    sessionId: o.sessionId,
    userId: o.userId,
    topicsCovered: o.topicsCovered,
    completedObjectives: o.completedObjectives || null,
    unfinishedObjectives: o.unfinishedObjectives || null,
    reflection: o.reflection || null,
    nextSteps: o.nextSteps || null,
    privateNotes: o.privateNotes || null,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
  };
}

interface FeedbackRecord extends SessionFeedback {
  reviewer?: { fullName: string } | null;
  reviewee?: { fullName: string } | null;
}

function formatFeedback(f: FeedbackRecord): SessionFeedbackDto {
  return {
    id: f.id,
    sessionId: f.sessionId,
    reviewerId: f.reviewerId,
    reviewerName: f.reviewer?.fullName || 'Student',
    revieweeId: f.revieweeId,
    revieweeName: f.reviewee?.fullName || 'Student',
    clarityRating: f.clarityRating,
    preparationRating: f.preparationRating,
    communicationRating: f.communicationRating,
    collaborationRating: f.collaborationRating,
    overallRating: f.overallRating,
    comment: f.comment || null,
    createdAt: f.createdAt.toISOString(),
  };
}

async function getEligibleCompletedSession(userId: string, sessionId: string) {
  const session = await prisma.learningSession.findUnique({
    where: { id: sessionId },
    include: { participants: true },
  });

  if (!session) {
    throw new AppError('Learning session not found', HTTP_STATUS.NOT_FOUND);
  }

  const isEligibleMember =
    session.organizerId === userId ||
    session.participants.some((p) => p.userId === userId && p.status === 'ACCEPTED');

  if (!isEligibleMember) {
    throw new AppError('Unauthorized: You are not an active participant in this session', HTTP_STATUS.FORBIDDEN);
  }

  if (session.status !== 'COMPLETED') {
    throw new AppError(
      'Learning outcomes and feedback are only available after the session is completed',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  return session;
}

export async function getLearningProgressSummary(userId: string): Promise<LearningProgressSummaryDto> {
  const [milestones, recentOutcomes, completedSessionsCount] = await Promise.all([
    prisma.learningMilestone.findMany({
      where: { userId },
      include: { skill: { select: { name: true } } },
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
    }),
    prisma.sessionOutcome.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      take: 10,
    }),
    prisma.learningSession.count({
      where: {
        status: 'COMPLETED',
        OR: [
          { organizerId: userId },
          { participants: { some: { userId, status: 'ACCEPTED' } } },
        ],
      },
    }),
  ]);

  const totalMilestones = milestones.length;
  const completedMilestones = milestones.filter((m) => m.status === 'COMPLETED').length;
  const inProgressMilestones = milestones.filter((m) => m.status === 'IN_PROGRESS').length;
  const progressPercent =
    totalMilestones > 0 ? Math.round((completedMilestones / totalMilestones) * 100) : 0;

  return {
    totalMilestones,
    completedMilestones,
    inProgressMilestones,
    progressPercent,
    milestones: milestones.map(formatMilestone),
    recentOutcomes: recentOutcomes.map(formatOutcome),
    completedSessionsCount,
  };
}

export async function createMilestone(
  userId: string,
  input: CreateMilestoneInput
): Promise<LearningMilestoneDto> {
  let skillId: string | undefined;
  if (input.learningGoalId) {
    const goal = await prisma.userLearningGoal.findFirst({
      where: {
        id: input.learningGoalId,
        profile: { userId },
      },
    });
    if (!goal) {
      throw new AppError('Learning goal not found for your profile', HTTP_STATUS.NOT_FOUND);
    }
    skillId = goal.skillId;
  } else if (input.skillName) {
    const skill = await prisma.skill.findFirst({
      where: { name: { equals: input.skillName.trim(), mode: 'insensitive' } },
    });
    if (skill) skillId = skill.id;
  }

  const created = await prisma.learningMilestone.create({
    data: {
      userId,
      learningGoalId: input.learningGoalId || null,
      skillId: skillId || null,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      status: 'NOT_STARTED',
    },
    include: { skill: { select: { name: true } } },
  });

  return formatMilestone(created);
}

export async function updateMilestone(
  userId: string,
  milestoneId: string,
  input: UpdateMilestoneInput
): Promise<LearningMilestoneDto> {
  const existing = await prisma.learningMilestone.findUnique({
    where: { id: milestoneId },
  });
  if (!existing) {
    throw new AppError('Milestone not found', HTTP_STATUS.NOT_FOUND);
  }
  if (existing.userId !== userId) {
    throw new AppError('Unauthorized access to milestone', HTTP_STATUS.FORBIDDEN);
  }

  const nextStatus = input.status ?? existing.status;
  const completedAt =
    nextStatus === 'COMPLETED'
      ? existing.completedAt || new Date()
      : null;

  const updated = await prisma.learningMilestone.update({
    where: { id: milestoneId },
    data: {
      title: input.title?.trim() ?? existing.title,
      description: input.description !== undefined ? input.description.trim() || null : existing.description,
      status: nextStatus,
      completedAt,
    },
    include: { skill: { select: { name: true } } },
  });

  return formatMilestone(updated);
}

export async function deleteMilestone(userId: string, milestoneId: string): Promise<void> {
  const existing = await prisma.learningMilestone.findUnique({
    where: { id: milestoneId },
  });
  if (!existing) {
    throw new AppError('Milestone not found', HTTP_STATUS.NOT_FOUND);
  }
  if (existing.userId !== userId) {
    throw new AppError('Unauthorized access to milestone', HTTP_STATUS.FORBIDDEN);
  }

  await prisma.learningMilestone.delete({ where: { id: milestoneId } });
}

export async function getSessionOutcome(
  userId: string,
  sessionId: string
): Promise<SessionOutcomeDto | null> {
  await getEligibleCompletedSession(userId, sessionId);

  const outcome = await prisma.sessionOutcome.findUnique({
    where: { sessionId_userId: { sessionId, userId } },
  });

  return outcome ? formatOutcome(outcome) : null;
}

export async function upsertSessionOutcome(
  userId: string,
  sessionId: string,
  input: UpsertSessionOutcomeInput
): Promise<SessionOutcomeDto> {
  await getEligibleCompletedSession(userId, sessionId);

  const outcome = await prisma.sessionOutcome.upsert({
    where: { sessionId_userId: { sessionId, userId } },
    update: {
      topicsCovered: input.topicsCovered.trim(),
      completedObjectives: input.completedObjectives?.trim() || null,
      unfinishedObjectives: input.unfinishedObjectives?.trim() || null,
      reflection: input.reflection?.trim() || null,
      nextSteps: input.nextSteps?.trim() || null,
      privateNotes: input.privateNotes?.trim() || null,
    },
    create: {
      sessionId,
      userId,
      topicsCovered: input.topicsCovered.trim(),
      completedObjectives: input.completedObjectives?.trim() || null,
      unfinishedObjectives: input.unfinishedObjectives?.trim() || null,
      reflection: input.reflection?.trim() || null,
      nextSteps: input.nextSteps?.trim() || null,
      privateNotes: input.privateNotes?.trim() || null,
    },
  });

  return formatOutcome(outcome);
}

export async function getSessionFeedback(
  userId: string,
  sessionId: string
): Promise<SessionFeedbackDto[]> {
  await getEligibleCompletedSession(userId, sessionId);

  // Participant-private by default: only return feedback given or received by current user
  const rows = await prisma.sessionFeedback.findMany({
    where: {
      sessionId,
      OR: [{ reviewerId: userId }, { revieweeId: userId }],
    },
    include: {
      reviewer: { select: { id: true, fullName: true } },
      reviewee: { select: { id: true, fullName: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return rows.map(formatFeedback);
}

export async function submitSessionFeedback(
  reviewerId: string,
  sessionId: string,
  input: SubmitSessionFeedbackInput
): Promise<SessionFeedbackDto> {
  if (reviewerId === input.revieweeId) {
    throw new AppError('Cannot submit feedback for yourself', HTTP_STATUS.BAD_REQUEST);
  }

  const session = await getEligibleCompletedSession(reviewerId, sessionId);

  const revieweeEligible =
    session.organizerId === input.revieweeId ||
    session.participants.some((p) => p.userId === input.revieweeId && p.status === 'ACCEPTED');

  if (!revieweeEligible) {
    throw new AppError('Reviewee was not an active participant in this session', HTTP_STATUS.BAD_REQUEST);
  }

  const existing = await prisma.sessionFeedback.findUnique({
    where: {
      sessionId_reviewerId_revieweeId: {
        sessionId,
        reviewerId,
        revieweeId: input.revieweeId,
      },
    },
  });
  if (existing) {
    throw new AppError('You have already submitted feedback for this participant in this session', HTTP_STATUS.CONFLICT);
  }

  const created = await prisma.sessionFeedback.create({
    data: {
      sessionId,
      reviewerId,
      revieweeId: input.revieweeId,
      clarityRating: input.clarityRating,
      preparationRating: input.preparationRating,
      communicationRating: input.communicationRating,
      collaborationRating: input.collaborationRating,
      overallRating: input.overallRating,
      comment: input.comment?.trim() || null,
    },
    include: {
      reviewer: { select: { id: true, fullName: true } },
      reviewee: { select: { id: true, fullName: true } },
    },
  });

  return formatFeedback(created);
}
