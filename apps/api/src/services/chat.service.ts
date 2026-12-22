import { prisma } from '../config/prisma.js';
import type { Message, Prisma } from '@prisma/client';
import { AppError } from '../middleware/errorHandler.js';
import { HTTP_STATUS, SOCKET_EVENTS } from '@skillswap/shared';
import type {
  ConversationDto,
  MessageDto,
  SendMessageInput,
  MessageMetadata,
  MessageType,
} from '@skillswap/shared';
import { getCanonicalPair } from './connection.service.js';
import { createNotification } from './notification.service.js';
import { getSocketIO, sendToUser, isUserOnline, clearUserTypingInConversation } from '../socket/index.js';

// Coalesces concurrent retries with the same (conversationId, senderId, clientTempId)
const inFlightMessages = new Map<string, Promise<MessageDto>>();

interface MessageRecord extends Message {
  sender?: { id?: string; fullName: string; avatarUrl: string | null } | null;
}

export function formatMessageDto(message: MessageRecord): MessageDto {
  return {
    id: message.id,
    conversationId: message.conversationId,
    senderId: message.senderId,
    senderName: message.sender?.fullName || 'Student',
    senderAvatar: message.sender?.avatarUrl || null,
    type: message.type as MessageType,
    content: message.content,
    metadata: (message.metadata as MessageMetadata) || null,
    isRead: message.isRead,
    readAt: message.readAt ? message.readAt.toISOString() : null,
    clientTempId: message.clientTempId || null,
    deliveryStatus: message.isRead ? 'read' : 'sent',
    createdAt: message.createdAt.toISOString(),
  };
}

export async function checkBlockBetween(userA: string, userB: string): Promise<boolean> {
  const block = await prisma.userBlock.findFirst({
    where: {
      OR: [
        { blockerId: userA, blockedId: userB },
        { blockerId: userB, blockedId: userA },
      ],
    },
  });
  return Boolean(block);
}

export async function getOrCreateDirectConversation(
  userId: string,
  targetUserId: string
): Promise<ConversationDto> {
  if (userId === targetUserId) {
    throw new AppError('Cannot start a conversation with yourself', HTTP_STATUS.BAD_REQUEST);
  }

  // Ensure target user exists
  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId },
    include: {
      profile: {
        select: { college: true },
      },
    },
  });

  if (!targetUser) {
    throw new AppError('Student not found', HTTP_STATUS.NOT_FOUND);
  }

  // Check blocking
  const isBlocked = await checkBlockBetween(userId, targetUserId);
  if (isBlocked) {
    throw new AppError('Unable to message this student due to privacy settings', HTTP_STATUS.FORBIDDEN);
  }

  const [user1Id, user2Id] = getCanonicalPair(userId, targetUserId);

  let conversation = await prisma.conversation.findUnique({
    where: {
      user1Id_user2Id: { user1Id, user2Id },
    },
    include: {
      user1: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
          profile: { select: { college: true } },
        },
      },
      user2: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
          profile: { select: { college: true } },
        },
      },
      messages: {
        take: 1,
        orderBy: { createdAt: 'desc' },
        include: {
          sender: { select: { id: true, fullName: true, avatarUrl: true } },
        },
      },
    },
  });

  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: {
        user1Id,
        user2Id,
      },
      include: {
        user1: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
            profile: { select: { college: true } },
          },
        },
        user2: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
            profile: { select: { college: true } },
          },
        },
        messages: {
          take: 1,
          orderBy: { createdAt: 'desc' },
          include: {
            sender: { select: { id: true, fullName: true, avatarUrl: true } },
          },
        },
      },
    });
  }

  const otherUser = conversation.user1Id === userId ? conversation.user2 : conversation.user1;
  const lastMsg = conversation.messages[0] ? formatMessageDto(conversation.messages[0]) : null;

  const unreadCount = await prisma.message.count({
    where: {
      conversationId: conversation.id,
      senderId: { not: userId },
      isRead: false,
    },
  });

  return {
    id: conversation.id,
    participant: {
      id: otherUser.id,
      fullName: otherUser.fullName,
      avatarUrl: otherUser.avatarUrl,
      college: otherUser.profile?.college || undefined,
      isOnline: isUserOnline(otherUser.id),
    },
    lastMessage: lastMsg,
    unreadCount,
    createdAt: conversation.createdAt.toISOString(),
    updatedAt: conversation.updatedAt.toISOString(),
  };
}

export async function getUserConversations(userId: string): Promise<ConversationDto[]> {
  const conversations = await prisma.conversation.findMany({
    where: {
      OR: [{ user1Id: userId }, { user2Id: userId }],
    },
    orderBy: [
      { lastMessageAt: 'desc' },
      { updatedAt: 'desc' },
    ],
    include: {
      user1: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
          profile: { select: { college: true } },
        },
      },
      user2: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
          profile: { select: { college: true } },
        },
      },
      messages: {
        take: 1,
        orderBy: { createdAt: 'desc' },
        include: {
          sender: { select: { id: true, fullName: true, avatarUrl: true } },
        },
      },
    },
  });

  // Filter out any conversations where either user has blocked the other
  const blocks = await prisma.userBlock.findMany({
    where: {
      OR: [{ blockerId: userId }, { blockedId: userId }],
    },
  });

  const blockedUserIds = new Set(
    blocks.map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId))
  );

  const visibleConversations = conversations.filter((conv) => {
    const otherUser = conv.user1Id === userId ? conv.user2 : conv.user1;
    return !blockedUserIds.has(otherUser.id);
  });

  // Batch-fetch unread counts in a single groupBy query instead of N+1 count queries
  const unreadRows =
    visibleConversations.length > 0
      ? await prisma.message.groupBy({
          by: ['conversationId'],
          where: {
            conversationId: { in: visibleConversations.map((c) => c.id) },
            senderId: { not: userId },
            isRead: false,
          },
          _count: { _all: true },
        })
      : [];

  const unreadByConv = new Map(unreadRows.map((r) => [r.conversationId, r._count._all]));

  const results: ConversationDto[] = visibleConversations.map((conv) => {
    const otherUser = conv.user1Id === userId ? conv.user2 : conv.user1;
    return {
      id: conv.id,
      participant: {
        id: otherUser.id,
        fullName: otherUser.fullName,
        avatarUrl: otherUser.avatarUrl,
        college: otherUser.profile?.college || undefined,
        isOnline: isUserOnline(otherUser.id),
      },
      lastMessage: conv.messages[0] ? formatMessageDto(conv.messages[0]) : null,
      unreadCount: unreadByConv.get(conv.id) || 0,
      createdAt: conv.createdAt.toISOString(),
      updatedAt: conv.updatedAt.toISOString(),
    };
  });

  return results;
}

export async function getConversationMessages(
  userId: string,
  conversationId: string,
  limit = 40,
  beforeMessageId?: string
): Promise<MessageDto[]> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
  });

  if (!conversation) {
    throw new AppError('Conversation not found', HTTP_STATUS.NOT_FOUND);
  }

  if (conversation.user1Id !== userId && conversation.user2Id !== userId) {
    throw new AppError('Unauthorized access to conversation', HTTP_STATUS.FORBIDDEN);
  }

  const otherUserId = conversation.user1Id === userId ? conversation.user2Id : conversation.user1Id;
  const isBlocked = await checkBlockBetween(userId, otherUserId);
  if (isBlocked) {
    throw new AppError('Access to this conversation is restricted', HTTP_STATUS.FORBIDDEN);
  }

  let cursorFilter = {};
  if (beforeMessageId) {
    const refMsg = await prisma.message.findFirst({
      where: { id: beforeMessageId, conversationId },
      select: { id: true, createdAt: true },
    });
    if (refMsg) {
      cursorFilter = {
        OR: [
          { createdAt: { lt: refMsg.createdAt } },
          { createdAt: refMsg.createdAt, id: { lt: refMsg.id } },
        ],
      };
    }
  }

  const messages = await prisma.message.findMany({
    where: {
      conversationId,
      ...cursorFilter,
    },
    take: Math.min(limit, 100),
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: {
      sender: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
        },
      },
    },
  });

  // Return in chronological ascending order
  return messages.reverse().map(formatMessageDto);
}

export async function sendMessage(
  senderId: string,
  conversationId: string,
  input: SendMessageInput
): Promise<MessageDto> {
  const { content, clientTempId } = input;

  if (!content || !content.trim()) {
    throw new AppError('Message content cannot be empty', HTTP_STATUS.BAD_REQUEST);
  }

  if (content.length > 5000) {
    throw new AppError('Message exceeds maximum length of 5000 characters', HTTP_STATUS.BAD_REQUEST);
  }

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      user1: { select: { id: true, fullName: true } },
      user2: { select: { id: true, fullName: true } },
    },
  });

  if (!conversation) {
    throw new AppError('Conversation not found', HTTP_STATUS.NOT_FOUND);
  }

  if (conversation.user1Id !== senderId && conversation.user2Id !== senderId) {
    throw new AppError('Unauthorized: You are not a participant in this conversation', HTTP_STATUS.FORBIDDEN);
  }

  const recipientId = conversation.user1Id === senderId ? conversation.user2Id : conversation.user1Id;

  // Enforce blocking rule
  const isBlocked = await checkBlockBetween(senderId, recipientId);
  if (isBlocked) {
    throw new AppError('Cannot send message due to privacy restrictions', HTTP_STATUS.FORBIDDEN);
  }

  // Idempotency: coalesce concurrent retries and prevent duplicate records for same clientTempId
  if (clientTempId) {
    const dedupKey = `${conversationId}:${senderId}:${clientTempId}`;
    const existingFlight = inFlightMessages.get(dedupKey);
    if (existingFlight) {
      return existingFlight;
    }

    const persistPromise = (async (): Promise<MessageDto> => {
      const existingDuplicate = await prisma.message.findFirst({
        where: {
          conversationId,
          senderId,
          clientTempId,
        },
        include: {
          sender: { select: { id: true, fullName: true, avatarUrl: true } },
        },
      });

      if (existingDuplicate) {
        return formatMessageDto(existingDuplicate);
      }

      return persistAndBroadcastMessage(senderId, recipientId, conversation, input);
    })();

    inFlightMessages.set(dedupKey, persistPromise);
    try {
      return await persistPromise;
    } finally {
      inFlightMessages.delete(dedupKey);
    }
  }

  return persistAndBroadcastMessage(senderId, recipientId, conversation, input);
}

async function persistAndBroadcastMessage(
  senderId: string,
  recipientId: string,
  conversation: {
    id: string;
    user1Id: string;
    user2Id: string;
    user1: { id: string; fullName: string };
    user2: { id: string; fullName: string };
  },
  input: SendMessageInput
): Promise<MessageDto> {
  const { content, type = 'TEXT', metadata, clientTempId } = input;
  const conversationId = conversation.id;
  const now = new Date();

  // Create message and update conversation in transaction
  const [createdMessage] = await prisma.$transaction([
    prisma.message.create({
      data: {
        conversationId,
        senderId,
        type,
        content: content.trim(),
        metadata: (metadata as Prisma.InputJsonValue) || undefined,
        clientTempId: clientTempId || null,
        createdAt: now,
      },
      include: {
        sender: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
    }),
    prisma.conversation.update({
      where: { id: conversationId },
      data: {
        lastMessageAt: now,
      },
    }),
  ]);

  const dto = formatMessageDto(createdMessage);

  // Clear active typing indicator for sender upon sending
  try {
    clearUserTypingInConversation(senderId, conversationId);
  } catch {
    // Non-blocking
  }

  // Emit real-time events via Socket.IO directly to both participants' user rooms
  // (every authenticated socket joins user:{userId}, avoiding duplicate delivery)
  try {
    const io = getSocketIO();
    if (io) {
      sendToUser(recipientId, SOCKET_EVENTS.MESSAGE_NEW, dto);
      sendToUser(senderId, SOCKET_EVENTS.MESSAGE_NEW, dto);
    }
  } catch {
    // Sockets failure should not break HTTP response
  }

  // Send persistent notification to recipient
  try {
    const sender = conversation.user1Id === senderId ? conversation.user1 : conversation.user2;
    await createNotification({
      userId: recipientId,
      actorId: senderId,
      type: 'NEW_MESSAGE',
      title: `New message from ${sender.fullName}`,
      body: type === 'CODE' ? `Shared a code snippet: ${content.slice(0, 60)}...` : content.slice(0, 100),
      data: {
        conversationId,
        messageId: dto.id,
      },
    });
  } catch {
    // Non-blocking notification
  }

  return dto;
}

export async function markConversationAsRead(
  userId: string,
  conversationId: string
): Promise<{ markedCount: number; readAt: string }> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
  });

  if (!conversation) {
    throw new AppError('Conversation not found', HTTP_STATUS.NOT_FOUND);
  }

  if (conversation.user1Id !== userId && conversation.user2Id !== userId) {
    throw new AppError('Unauthorized access to conversation', HTTP_STATUS.FORBIDDEN);
  }

  const otherUserId = conversation.user1Id === userId ? conversation.user2Id : conversation.user1Id;
  if (await checkBlockBetween(userId, otherUserId)) {
    throw new AppError('Access to this conversation is restricted', HTTP_STATUS.FORBIDDEN);
  }

  const now = new Date();
  const updateResult = await prisma.message.updateMany({
    where: {
      conversationId,
      senderId: { not: userId },
      isRead: false,
    },
    data: {
      isRead: true,
      readAt: now,
    },
  });

  const readPayload = {
    conversationId,
    readerId: userId,
    readAt: now.toISOString(),
  };

  try {
    const io = getSocketIO();
    if (io) {
      sendToUser(otherUserId, SOCKET_EVENTS.MESSAGE_READ, readPayload);
      sendToUser(userId, SOCKET_EVENTS.MESSAGE_READ, readPayload);
    }
  } catch {
    // Sockets failure should not break response
  }

  return {
    markedCount: updateResult.count,
    readAt: now.toISOString(),
  };
}
