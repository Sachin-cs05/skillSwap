import { prisma } from '../config/prisma.js';
import type { SkillExchange } from '@prisma/client';
import { AppError } from '../middleware/errorHandler.js';
import { HTTP_STATUS } from '@skillswap/shared';
import type {
  SkillExchangeDto,
  SkillExchangeStatus,
  CreateSkillExchangeInput,
  CounterProposeSkillExchangeInput,
} from '@skillswap/shared';
import { getCanonicalPair } from './connection.service.js';
import { checkBlockBetween } from './chat.service.js';
import { createNotification } from './notification.service.js';

interface SkillExchangeRecord extends SkillExchange {
  proposer?: { id: string; fullName: string; avatarUrl: string | null } | null;
  recipient?: { id: string; fullName: string; avatarUrl: string | null } | null;
  offeredSkill?: { id: string; name: string } | null;
  requestedSkill?: { id: string; name: string } | null;
}

function formatSkillExchangeDto(ex: SkillExchangeRecord): SkillExchangeDto {
  return {
    id: ex.id,
    proposerId: ex.proposerId,
    proposerName: ex.proposer?.fullName || 'Student',
    proposerAvatar: ex.proposer?.avatarUrl || null,
    recipientId: ex.recipientId,
    recipientName: ex.recipient?.fullName || 'Student',
    recipientAvatar: ex.recipient?.avatarUrl || null,
    offeredSkill: {
      id: ex.offeredSkill?.id || ex.offeredSkillId,
      name: ex.offeredSkill?.name || 'Skill',
    },
    requestedSkill: {
      id: ex.requestedSkill?.id || ex.requestedSkillId,
      name: ex.requestedSkill?.name || 'Skill',
    },
    objectives: ex.objectives,
    proposedStartTime: ex.proposedStartTime.toISOString(),
    durationMinutes: ex.durationMinutes,
    notes: ex.notes || null,
    status: ex.status as SkillExchangeStatus,
    counterStartTime: ex.counterStartTime ? ex.counterStartTime.toISOString() : null,
    counterDurationMinutes: ex.counterDurationMinutes ?? null,
    counterNotes: ex.counterNotes || null,
    linkedSessionId: ex.linkedSessionId || null,
    respondedById: ex.respondedById || null,
    respondedAt: ex.respondedAt ? ex.respondedAt.toISOString() : null,
    createdAt: ex.createdAt.toISOString(),
    updatedAt: ex.updatedAt.toISOString(),
  };
}

const EXCHANGE_INCLUDE = {
  proposer: { select: { id: true, fullName: true, avatarUrl: true } },
  recipient: { select: { id: true, fullName: true, avatarUrl: true } },
  offeredSkill: { select: { id: true, name: true } },
  requestedSkill: { select: { id: true, name: true } },
};

async function findOrValidateSkill(skillName: string) {
  const trimmed = skillName.trim();
  const existing = await prisma.skill.findFirst({
    where: { name: { equals: trimmed, mode: 'insensitive' } },
  });
  if (!existing) {
    throw new AppError(`Skill "${trimmed}" was not found`, HTTP_STATUS.BAD_REQUEST);
  }
  return existing;
}

export async function createSkillExchange(
  proposerId: string,
  input: CreateSkillExchangeInput
): Promise<SkillExchangeDto> {
  if (proposerId === input.recipientId) {
    throw new AppError('Cannot propose a skill exchange with yourself', HTTP_STATUS.BAD_REQUEST);
  }

  const recipient = await prisma.user.findUnique({
    where: { id: input.recipientId },
    select: { id: true, isEmailVerified: true, fullName: true },
  });
  if (!recipient) {
    throw new AppError('Recipient student not found', HTTP_STATUS.NOT_FOUND);
  }
  if (!recipient.isEmailVerified) {
    throw new AppError('Recipient must have a verified email to participate in exchanges', HTTP_STATUS.BAD_REQUEST);
  }

  if (await checkBlockBetween(proposerId, input.recipientId)) {
    throw new AppError('Cannot propose skill exchange due to privacy restrictions', HTTP_STATUS.FORBIDDEN);
  }

  const [user1Id, user2Id] = getCanonicalPair(proposerId, input.recipientId);
  const friendship = await prisma.friendship.findUnique({
    where: { user1Id_user2Id: { user1Id, user2Id } },
  });
  if (!friendship) {
    throw new AppError('You must be connected with this student to propose a skill exchange', HTTP_STATUS.FORBIDDEN);
  }

  const proposedStart = new Date(input.proposedStartTime);
  if (Number.isNaN(proposedStart.getTime()) || proposedStart.getTime() <= Date.now()) {
    throw new AppError('Proposed start time must be in the future', HTTP_STATUS.BAD_REQUEST);
  }

  const offeredSkill = await findOrValidateSkill(input.offeredSkillName);
  const requestedSkill = await findOrValidateSkill(input.requestedSkillName);
  if (offeredSkill.id === requestedSkill.id) {
    throw new AppError('Offered and requested skills must be different', HTTP_STATUS.BAD_REQUEST);
  }

  const exchange = await prisma.skillExchange.create({
    data: {
      proposerId,
      recipientId: input.recipientId,
      offeredSkillId: offeredSkill.id,
      requestedSkillId: requestedSkill.id,
      objectives: input.objectives.trim(),
      proposedStartTime: proposedStart,
      durationMinutes: input.durationMinutes,
      notes: input.notes?.trim() || null,
      status: 'PENDING',
    },
    include: EXCHANGE_INCLUDE,
  });

  try {
    await createNotification({
      userId: input.recipientId,
      actorId: proposerId,
      type: 'SKILL_EXCHANGE_RECEIVED',
      title: 'New skill exchange proposal',
      body: `${exchange.proposer.fullName} proposed exchanging ${offeredSkill.name} for ${requestedSkill.name}`,
      data: { exchangeId: exchange.id },
    });
  } catch {
    // Non-blocking notification
  }

  return formatSkillExchangeDto(exchange);
}

export async function listUserExchanges(userId: string): Promise<SkillExchangeDto[]> {
  const blocks = await prisma.userBlock.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  const blockedIds = new Set(blocks.map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId)));

  const exchanges = await prisma.skillExchange.findMany({
    where: {
      OR: [{ proposerId: userId }, { recipientId: userId }],
    },
    orderBy: { updatedAt: 'desc' },
    include: EXCHANGE_INCLUDE,
  });

  return exchanges
    .filter((ex) => {
      const otherId = ex.proposerId === userId ? ex.recipientId : ex.proposerId;
      return !blockedIds.has(otherId);
    })
    .map(formatSkillExchangeDto);
}

export async function getSkillExchangeById(
  userId: string,
  exchangeId: string
): Promise<SkillExchangeDto> {
  const exchange = await prisma.skillExchange.findUnique({
    where: { id: exchangeId },
    include: EXCHANGE_INCLUDE,
  });
  if (!exchange) {
    throw new AppError('Skill exchange not found', HTTP_STATUS.NOT_FOUND);
  }
  if (exchange.proposerId !== userId && exchange.recipientId !== userId) {
    throw new AppError('Unauthorized access to skill exchange', HTTP_STATUS.FORBIDDEN);
  }
  return formatSkillExchangeDto(exchange);
}

export async function acceptSkillExchange(
  userId: string,
  exchangeId: string
): Promise<SkillExchangeDto> {
  const existing = await prisma.skillExchange.findUnique({
    where: { id: exchangeId },
    include: EXCHANGE_INCLUDE,
  });
  if (!existing) {
    throw new AppError('Skill exchange not found', HTTP_STATUS.NOT_FOUND);
  }
  if (existing.proposerId !== userId && existing.recipientId !== userId) {
    throw new AppError('Unauthorized access to skill exchange', HTTP_STATUS.FORBIDDEN);
  }

  // Idempotent return if already accepted with linked session
  if (existing.status === 'ACCEPTED' && existing.linkedSessionId) {
    return formatSkillExchangeDto(existing);
  }

  if (existing.status === 'PENDING') {
    if (existing.recipientId !== userId) {
      throw new AppError('Only the recipient can accept a pending exchange proposal', HTTP_STATUS.FORBIDDEN);
    }
  } else if (existing.status === 'COUNTER_PROPOSED') {
    if (existing.respondedById === userId) {
      throw new AppError('Waiting for the other participant to respond to your counter-proposal', HTTP_STATUS.FORBIDDEN);
    }
  } else {
    throw new AppError(`Cannot accept a skill exchange in ${existing.status} status`, HTTP_STATUS.BAD_REQUEST);
  }

  const otherUserId = existing.proposerId === userId ? existing.recipientId : existing.proposerId;
  if (await checkBlockBetween(userId, otherUserId)) {
    throw new AppError('Cannot accept skill exchange due to privacy restrictions', HTTP_STATUS.FORBIDDEN);
  }

  const startTime = existing.counterStartTime || existing.proposedStartTime;
  const durationMinutes = existing.counterDurationMinutes || existing.durationMinutes;
  const endTime = new Date(startTime.getTime() + durationMinutes * 60 * 1000);

  const updated = await prisma.$transaction(async (tx) => {
    // Re-check status inside transaction for concurrency safety
    const fresh = await tx.skillExchange.findUnique({
      where: { id: exchangeId },
      include: EXCHANGE_INCLUDE,
    });
    if (!fresh) throw new AppError('Skill exchange not found', HTTP_STATUS.NOT_FOUND);
    if (fresh.status === 'ACCEPTED' && fresh.linkedSessionId) {
      return fresh;
    }

    // Check scheduling conflicts for both participants
    const conflict = await tx.learningSession.findFirst({
      where: {
        status: { in: ['ACCEPTED', 'PENDING'] },
        OR: [
          { organizerId: { in: [fresh.proposerId, fresh.recipientId] } },
          {
            participants: {
              some: {
                userId: { in: [fresh.proposerId, fresh.recipientId] },
                status: { in: ['ACCEPTED', 'PENDING'] },
              },
            },
          },
        ],
        AND: [{ startTime: { lt: endTime } }, { endTime: { gt: startTime } }],
      },
      select: { id: true, title: true },
    });

    if (conflict) {
      throw new AppError(
        `Scheduling conflict with existing session "${conflict.title}". Please counter-propose a different time.`,
        HTTP_STATUS.CONFLICT
      );
    }

    const session = await tx.learningSession.create({
      data: {
        organizerId: fresh.proposerId,
        title: `Skill Exchange: ${fresh.offeredSkill.name} ↔ ${fresh.requestedSkill.name}`,
        topic: `${fresh.offeredSkill.name} & ${fresh.requestedSkill.name}`,
        description: fresh.counterNotes || fresh.notes || undefined,
        objectives: fresh.objectives,
        startTime,
        endTime,
        timeZone: 'UTC',
        mode: 'ONLINE',
        status: 'ACCEPTED',
        participants: {
          create: [
            { userId: fresh.proposerId, role: 'ORGANIZER', status: 'ACCEPTED' },
            { userId: fresh.recipientId, role: 'INVITEE', status: 'ACCEPTED' },
          ],
        },
      },
    });

    return tx.skillExchange.update({
      where: { id: exchangeId },
      data: {
        status: 'ACCEPTED',
        linkedSessionId: session.id,
        respondedById: userId,
        respondedAt: new Date(),
      },
      include: EXCHANGE_INCLUDE,
    });
  }, { maxWait: 10000, timeout: 15000 });

  try {
    await createNotification({
      userId: otherUserId,
      actorId: userId,
      type: 'SKILL_EXCHANGE_ACCEPTED',
      title: 'Skill exchange accepted',
      body: `Your skill exchange (${updated.offeredSkill.name} ↔ ${updated.requestedSkill.name}) was accepted and scheduled.`,
      data: { exchangeId: updated.id, sessionId: updated.linkedSessionId },
    });
  } catch {
    // Non-blocking
  }

  return formatSkillExchangeDto(updated);
}

export async function declineSkillExchange(
  userId: string,
  exchangeId: string
): Promise<SkillExchangeDto> {
  const existing = await prisma.skillExchange.findUnique({
    where: { id: exchangeId },
    include: EXCHANGE_INCLUDE,
  });
  if (!existing) {
    throw new AppError('Skill exchange not found', HTTP_STATUS.NOT_FOUND);
  }
  if (existing.proposerId !== userId && existing.recipientId !== userId) {
    throw new AppError('Unauthorized access to skill exchange', HTTP_STATUS.FORBIDDEN);
  }
  if (existing.status === 'PENDING' && existing.recipientId !== userId) {
    throw new AppError('Only the recipient can decline a pending proposal', HTTP_STATUS.FORBIDDEN);
  }
  if (existing.status === 'COUNTER_PROPOSED' && existing.respondedById === userId) {
    throw new AppError('Cannot decline your own counter-proposal', HTTP_STATUS.FORBIDDEN);
  }
  if (!['PENDING', 'COUNTER_PROPOSED'].includes(existing.status)) {
    throw new AppError(`Cannot decline a skill exchange in ${existing.status} status`, HTTP_STATUS.BAD_REQUEST);
  }

  const updated = await prisma.skillExchange.update({
    where: { id: exchangeId },
    data: {
      status: 'DECLINED',
      respondedById: userId,
      respondedAt: new Date(),
    },
    include: EXCHANGE_INCLUDE,
  });

  const otherUserId = existing.proposerId === userId ? existing.recipientId : existing.proposerId;
  try {
    await createNotification({
      userId: otherUserId,
      actorId: userId,
      type: 'SKILL_EXCHANGE_DECLINED',
      title: 'Skill exchange declined',
      body: `Skill exchange (${updated.offeredSkill.name} ↔ ${updated.requestedSkill.name}) was declined.`,
      data: { exchangeId: updated.id },
    });
  } catch {
    // Non-blocking
  }

  return formatSkillExchangeDto(updated);
}

export async function counterProposeSkillExchange(
  userId: string,
  exchangeId: string,
  input: CounterProposeSkillExchangeInput
): Promise<SkillExchangeDto> {
  const existing = await prisma.skillExchange.findUnique({
    where: { id: exchangeId },
    include: EXCHANGE_INCLUDE,
  });
  if (!existing) {
    throw new AppError('Skill exchange not found', HTTP_STATUS.NOT_FOUND);
  }
  if (existing.proposerId !== userId && existing.recipientId !== userId) {
    throw new AppError('Unauthorized access to skill exchange', HTTP_STATUS.FORBIDDEN);
  }
  if (existing.status === 'PENDING' && existing.recipientId !== userId) {
    throw new AppError('Only the recipient can counter-propose a pending exchange', HTTP_STATUS.FORBIDDEN);
  }
  if (existing.status === 'COUNTER_PROPOSED' && existing.respondedById === userId) {
    throw new AppError('Waiting for the other participant to respond', HTTP_STATUS.FORBIDDEN);
  }
  if (!['PENDING', 'COUNTER_PROPOSED'].includes(existing.status)) {
    throw new AppError(`Cannot counter-propose an exchange in ${existing.status} status`, HTTP_STATUS.BAD_REQUEST);
  }

  const counterStart = new Date(input.counterStartTime);
  if (Number.isNaN(counterStart.getTime()) || counterStart.getTime() <= Date.now()) {
    throw new AppError('Counter-proposed time must be in the future', HTTP_STATUS.BAD_REQUEST);
  }

  const updated = await prisma.skillExchange.update({
    where: { id: exchangeId },
    data: {
      status: 'COUNTER_PROPOSED',
      counterStartTime: counterStart,
      counterDurationMinutes: input.counterDurationMinutes,
      counterNotes: input.counterNotes?.trim() || null,
      respondedById: userId,
      respondedAt: new Date(),
    },
    include: EXCHANGE_INCLUDE,
  });

  const otherUserId = existing.proposerId === userId ? existing.recipientId : existing.proposerId;
  try {
    await createNotification({
      userId: otherUserId,
      actorId: userId,
      type: 'SKILL_EXCHANGE_COUNTER_PROPOSED',
      title: 'Skill exchange counter-proposal',
      body: `A new time was suggested for ${updated.offeredSkill.name} ↔ ${updated.requestedSkill.name}.`,
      data: { exchangeId: updated.id },
    });
  } catch {
    // Non-blocking
  }

  return formatSkillExchangeDto(updated);
}

export async function cancelSkillExchange(
  userId: string,
  exchangeId: string
): Promise<SkillExchangeDto> {
  const existing = await prisma.skillExchange.findUnique({
    where: { id: exchangeId },
    include: EXCHANGE_INCLUDE,
  });
  if (!existing) {
    throw new AppError('Skill exchange not found', HTTP_STATUS.NOT_FOUND);
  }
  if (existing.proposerId !== userId && existing.recipientId !== userId) {
    throw new AppError('Unauthorized access to skill exchange', HTTP_STATUS.FORBIDDEN);
  }
  if (['PENDING', 'COUNTER_PROPOSED'].includes(existing.status) && existing.proposerId !== userId) {
    throw new AppError('Only the proposer can cancel a pending exchange; recipients can decline it.', HTTP_STATUS.FORBIDDEN);
  }
  if (!['PENDING', 'COUNTER_PROPOSED', 'ACCEPTED'].includes(existing.status)) {
    throw new AppError(`Cannot cancel a skill exchange in ${existing.status} status`, HTTP_STATUS.BAD_REQUEST);
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (existing.linkedSessionId) {
      await tx.learningSession.update({
        where: { id: existing.linkedSessionId },
        data: { status: 'CANCELLED', cancelReason: 'Linked skill exchange was cancelled' },
      });
    }
    return tx.skillExchange.update({
      where: { id: exchangeId },
      data: {
        status: 'CANCELLED',
        respondedById: userId,
        respondedAt: new Date(),
      },
      include: EXCHANGE_INCLUDE,
    });
  });

  const otherUserId = existing.proposerId === userId ? existing.recipientId : existing.proposerId;
  try {
    await createNotification({
      userId: otherUserId,
      actorId: userId,
      type: 'SKILL_EXCHANGE_CANCELLED',
      title: 'Skill exchange cancelled',
      body: `Skill exchange (${updated.offeredSkill.name} ↔ ${updated.requestedSkill.name}) was cancelled.`,
      data: { exchangeId: updated.id },
    });
  } catch {
    // Non-blocking
  }

  return formatSkillExchangeDto(updated);
}
