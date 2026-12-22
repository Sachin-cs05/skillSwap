import type { Socket } from 'socket.io';
import { prisma } from '../../config/prisma.js';
import { logger } from '../../utils/logger.js';
import { socketRateLimiter } from '../../utils/socketRateLimit.js';
import { SOCKET_EVENTS, type SendMessageInput } from '@skillswap/shared';
import { conversationIdParamSchema, socketMessageSendSchema } from '../../validations/realtime.validation.js';
import { ensureSocketVerifiedAndActive, isBlockedBetween } from '../auth.js';
import { clearTypingForSocket, setTypingTimer, type SocketAck } from '../state.js';

export function registerChatHandlers(socket: Socket, userId: string): void {
  socket.on(SOCKET_EVENTS.ROOM_JOIN, async (conversationId: string, ack?: SocketAck) => {
    try {
      await ensureSocketVerifiedAndActive(socket);

      const parsedConv = conversationIdParamSchema.safeParse(conversationId);
      if (!parsedConv.success) {
        ack?.({ success: false, error: 'Conversation ID required' });
        return;
      }
      const safeConvId = parsedConv.data;

      const conversation = await prisma.conversation.findUnique({
        where: { id: safeConvId },
      });

      if (!conversation || (conversation.user1Id !== userId && conversation.user2Id !== userId)) {
        ack?.({ success: false, error: 'Unauthorized to join conversation room' });
        return;
      }

      const otherUserId = conversation.user1Id === userId ? conversation.user2Id : conversation.user1Id;
      if (await isBlockedBetween(userId, otherUserId)) {
        ack?.({ success: false, error: 'Cannot join room due to privacy restrictions' });
        return;
      }

      socket.join(`conversation:${safeConvId}`);
      ack?.({ success: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to join conversation';
      logger.error(`Error joining room: ${conversationId}`, err);
      ack?.({ success: false, error: msg });
    }
  });

  socket.on(SOCKET_EVENTS.ROOM_LEAVE, (conversationId: string, ack?: SocketAck) => {
    const parsedConv = conversationIdParamSchema.safeParse(conversationId);
    if (parsedConv.success) {
      clearTypingForSocket(socket.id, userId, parsedConv.data, true);
      socket.leave(`conversation:${parsedConv.data}`);
    }
    ack?.({ success: true });
  });

  socket.on(
    SOCKET_EVENTS.MESSAGE_SEND,
    async (payload: unknown, ack?: SocketAck) => {
      try {
        if (!socketRateLimiter.check(`${socket.id}:chat_msg`, 30, 10000)) {
          ack?.({ success: false, error: 'Rate limit exceeded for sending messages' });
          return;
        }

        await ensureSocketVerifiedAndActive(socket);

        const parsed = socketMessageSendSchema.safeParse(payload);
        if (!parsed.success) {
          ack?.({
            success: false,
            error: parsed.error.issues[0]?.message || 'Invalid message payload',
          });
          return;
        }

        const { sendMessage } = await import('../../services/chat.service.js');
        const message = await sendMessage(userId, parsed.data.conversationId, {
          content: parsed.data.content,
          type: parsed.data.type,
          metadata: parsed.data.metadata ?? undefined,
          clientTempId: parsed.data.clientTempId,
        } as SendMessageInput);

        ack?.({ success: true, message });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to send message';
        logger.error('Error sending message via socket:', msg);
        ack?.({ success: false, error: msg });
      }
    }
  );

  socket.on(SOCKET_EVENTS.TYPING_START, async (conversationId: string, ack?: SocketAck) => {
    try {
      if (!socketRateLimiter.check(`${socket.id}:typing`, 60, 10000)) return;
      await ensureSocketVerifiedAndActive(socket);

      const parsedConv = conversationIdParamSchema.safeParse(conversationId);
      if (!parsedConv.success) {
        ack?.({ success: false, error: 'Invalid conversation ID' });
        return;
      }
      const convId = parsedConv.data;

      const conversation = await prisma.conversation.findUnique({ where: { id: convId } });
      if (!conversation || (conversation.user1Id !== userId && conversation.user2Id !== userId)) {
        ack?.({ success: false, error: 'Unauthorized conversation typing event' });
        return;
      }
      const otherUserId = conversation.user1Id === userId ? conversation.user2Id : conversation.user1Id;
      if (await isBlockedBetween(userId, otherUserId)) {
        ack?.({ success: false, error: 'Typing blocked due to privacy restrictions' });
        return;
      }

      socket.to(`conversation:${convId}`).emit(SOCKET_EVENTS.TYPING_START, {
        conversationId: convId,
        userId,
      });

      setTypingTimer(socket.id, userId, convId);
      ack?.({ success: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Typing failed';
      logger.error('Error in typing:start:', err);
      ack?.({ success: false, error: msg });
    }
  });

  socket.on(SOCKET_EVENTS.TYPING_STOP, async (conversationId: string, ack?: SocketAck) => {
    try {
      if (!socketRateLimiter.check(`${socket.id}:typing`, 60, 10000)) return;
      await ensureSocketVerifiedAndActive(socket);

      const parsedConv = conversationIdParamSchema.safeParse(conversationId);
      if (!parsedConv.success) {
        ack?.({ success: false, error: 'Invalid conversation ID' });
        return;
      }
      const convId = parsedConv.data;

      const conversation = await prisma.conversation.findUnique({ where: { id: convId } });
      if (!conversation || (conversation.user1Id !== userId && conversation.user2Id !== userId)) {
        ack?.({ success: false, error: 'Unauthorized conversation typing event' });
        return;
      }
      const otherUserId = conversation.user1Id === userId ? conversation.user2Id : conversation.user1Id;
      if (await isBlockedBetween(userId, otherUserId)) {
        ack?.({ success: false, error: 'Typing blocked due to privacy restrictions' });
        return;
      }

      clearTypingForSocket(socket.id, userId, convId, true);
      ack?.({ success: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Typing failed';
      logger.error('Error in typing:stop:', err);
      ack?.({ success: false, error: msg });
    }
  });
}
