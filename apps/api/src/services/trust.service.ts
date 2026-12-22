import { prisma } from '../config/prisma.js';
import type { Report } from '@prisma/client';
import { AppError } from '../middleware/errorHandler.js';
import { HTTP_STATUS } from '@skillswap/shared';
import type {
  ReportDto,
  CreateReportInput,
  UpdateReportStatusInput,
  ReportStatus,
  ReportTargetType,
  ReportCategory,
  PrivacySettingsDto,
} from '@skillswap/shared';
import { verifyPassword } from '../utils/security.js';
import { disconnectUserSockets } from '../socket/index.js';

function formatReport(r: Report): ReportDto {
  return {
    id: r.id,
    reporterId: r.reporterId,
    targetType: r.targetType as ReportTargetType,
    targetId: r.targetId,
    category: r.category as ReportCategory,
    description: r.description || null,
    status: r.status as ReportStatus,
    reviewerId: r.reviewerId || null,
    resolutionNotes: r.resolutionNotes || null,
    resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

async function assertReporterCanAccessTarget(
  reporterId: string,
  targetType: ReportTargetType,
  targetId: string
): Promise<void> {
  if (targetType === 'PROFILE') {
    if (targetId === reporterId) {
      throw new AppError('Cannot report your own profile', HTTP_STATUS.BAD_REQUEST);
    }
    const user = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true } });
    if (!user) throw new AppError('Reported profile not found', HTTP_STATUS.NOT_FOUND);
    return;
  }

  if (targetType === 'MESSAGE') {
    const msg = await prisma.message.findUnique({
      where: { id: targetId },
      include: { conversation: { select: { user1Id: true, user2Id: true } } },
    });
    if (!msg) throw new AppError('Reported message not found', HTTP_STATUS.NOT_FOUND);
    if (
      msg.conversation.user1Id !== reporterId &&
      msg.conversation.user2Id !== reporterId
    ) {
      throw new AppError('Unauthorized to report this message', HTTP_STATUS.FORBIDDEN);
    }
    return;
  }

  if (targetType === 'RESOURCE') {
    const res = await prisma.learningResource.findUnique({
      where: { id: targetId },
      select: { id: true, creatorId: true, targetUserId: true, isPrivate: true },
    });
    if (!res) throw new AppError('Reported resource not found', HTTP_STATUS.NOT_FOUND);
    if (res.isPrivate && res.creatorId !== reporterId && res.targetUserId !== reporterId) {
      throw new AppError('Unauthorized to report this private resource', HTTP_STATUS.FORBIDDEN);
    }
    return;
  }

  if (targetType === 'STUDY_ROOM') {
    const room = await prisma.studyRoom.findUnique({
      where: { id: targetId },
      include: { participants: { select: { userId: true, leftAt: true } } },
    });
    if (!room) throw new AppError('Reported study room not found', HTTP_STATUS.NOT_FOUND);
    const isMember =
      room.creatorId === reporterId ||
      room.participants.some((p) => p.userId === reporterId && !p.leftAt);
    if (!isMember) {
      throw new AppError('Unauthorized to report this study room', HTTP_STATUS.FORBIDDEN);
    }
  }
}

export async function submitReport(
  reporterId: string,
  input: CreateReportInput
): Promise<ReportDto> {
  await assertReporterCanAccessTarget(reporterId, input.targetType, input.targetId);

  const existing = await prisma.report.findUnique({
    where: {
      reporterId_targetType_targetId: {
        reporterId,
        targetType: input.targetType,
        targetId: input.targetId,
      },
    },
  });
  if (existing) {
    throw new AppError('You have already submitted a report for this item', HTTP_STATUS.CONFLICT);
  }

  const created = await prisma.report.create({
    data: {
      reporterId,
      targetType: input.targetType,
      targetId: input.targetId,
      category: input.category,
      description: input.description?.trim() || null,
      status: 'PENDING',
    },
  });

  return formatReport(created);
}

export async function listMyReports(reporterId: string): Promise<ReportDto[]> {
  const reports = await prisma.report.findMany({
    where: { reporterId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return reports.map(formatReport);
}

export async function assertModerator(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  if (!user || user.role !== 'MODERATOR') {
    throw new AppError('Moderator permissions required', HTTP_STATUS.FORBIDDEN);
  }
}

export async function listModerationReports(
  moderatorId: string,
  statusFilter?: ReportStatus
): Promise<ReportDto[]> {
  await assertModerator(moderatorId);

  const reports = await prisma.report.findMany({
    where: statusFilter ? { status: statusFilter } : undefined,
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  return reports.map(formatReport);
}

export async function updateModerationReport(
  moderatorId: string,
  reportId: string,
  input: UpdateReportStatusInput
): Promise<ReportDto> {
  await assertModerator(moderatorId);

  const existing = await prisma.report.findUnique({ where: { id: reportId } });
  if (!existing) {
    throw new AppError('Report not found', HTTP_STATUS.NOT_FOUND);
  }

  const isTerminal = input.status === 'RESOLVED' || input.status === 'DISMISSED';
  const updated = await prisma.report.update({
    where: { id: reportId },
    data: {
      status: input.status,
      reviewerId: moderatorId,
      resolutionNotes:
        input.resolutionNotes !== undefined
          ? input.resolutionNotes.trim() || null
          : existing.resolutionNotes,
      resolvedAt: isTerminal ? existing.resolvedAt || new Date() : null,
    },
  });

  return formatReport(updated);
}

export async function getPrivacySettings(userId: string): Promise<PrivacySettingsDto> {
  const pref = await prisma.userPreference.findUnique({
    where: { userId },
    select: { discoverable: true, showOnlineStatus: true },
  });
  return {
    discoverable: pref?.discoverable ?? true,
    showOnlineStatus: pref?.showOnlineStatus ?? true,
  };
}

export async function updatePrivacySettings(
  userId: string,
  input: PrivacySettingsDto
): Promise<PrivacySettingsDto> {
  const pref = await prisma.userPreference.upsert({
    where: { userId },
    update: {
      discoverable: input.discoverable,
      showOnlineStatus: input.showOnlineStatus,
    },
    create: {
      userId,
      discoverable: input.discoverable,
      showOnlineStatus: input.showOnlineStatus,
    },
    select: { discoverable: true, showOnlineStatus: true },
  });
  return pref;
}

export async function deleteMyAccount(userId: string, password: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true },
  });
  if (!user) {
    throw new AppError('Account not found', HTTP_STATUS.NOT_FOUND);
  }

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    throw new AppError('Incorrect password. Account deletion aborted.', HTTP_STATUS.UNAUTHORIZED);
  }

  // Disconnect active sockets immediately
  try {
    disconnectUserSockets(userId);
  } catch {
    // Non-blocking
  }

  // Delete user and cascade personal records while leaving unrelated users intact
  await prisma.$transaction(async (tx) => {
    await tx.refreshSession.deleteMany({ where: { userId } });
    await tx.user.delete({ where: { id: userId } });
  });
}
