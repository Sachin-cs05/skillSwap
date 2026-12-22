import type { Server as SocketIOServer, Socket } from 'socket.io';
import { prisma } from '../../config/prisma.js';
import { logger } from '../../utils/logger.js';
import { socketRateLimiter } from '../../utils/socketRateLimit.js';
import { SOCKET_EVENTS } from '@skillswap/shared';
import { authorizeStudyRoomAccess } from '../../services/studyRoomAuth.service.js';
import {
  studyRoomJoinPayloadSchema,
  studyRoomSignalPayloadSchema,
  whiteboardClearPayloadSchema,
  whiteboardCursorPayloadSchema,
  whiteboardDrawStepPayloadSchema,
  whiteboardInitPayloadSchema,
  whiteboardSavePayloadSchema,
} from '../../validations/studyRoom.validation.js';
import { isBlockedBetween } from '../auth.js';
import {
  MAX_ROOM_MEDIA_PARTICIPANTS,
  getPublicRoomMediaList,
  removeUserFromRoomMedia,
  roomMediaParticipants,
  type RoomMediaMember,
  type SocketAck,
} from '../state.js';

export function registerStudyRoomHandlers(
  io: SocketIOServer,
  socket: Socket,
  userId: string
): void {
  socket.on(SOCKET_EVENTS.STUDY_ROOM_JOIN, async (payload: unknown, ack?: SocketAck) => {
    try {
      const parsed = studyRoomJoinPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ success: false, error: parsed.error.issues[0]?.message || 'Room ID required' });
        return;
      }

      const { roomId } = parsed.data;
      const { role } = await authorizeStudyRoomAccess(userId, roomId, 'JOIN_SOCKET', {
        requireVerifiedEmail: true,
        requireActive: true,
      });

      const roomChannel = `study_room:${roomId}`;
      socket.join(roomChannel);

      const currentUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, fullName: true, avatarUrl: true },
      });

      socket.to(roomChannel).emit(SOCKET_EVENTS.STUDY_ROOM_USER_JOINED, {
        roomId,
        user: currentUser,
        role,
      });

      logger.info(`User ${userId} joined study room ${roomChannel}`);
      ack?.({
        success: true,
        roomId,
        role,
        mediaParticipants: getPublicRoomMediaList(roomId),
        maxMediaParticipants: MAX_ROOM_MEDIA_PARTICIPANTS,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Join failed';
      logger.error('Error handling study-room:join:', err);
      ack?.({ success: false, error: msg });
    }
  });

  socket.on(SOCKET_EVENTS.STUDY_ROOM_LEAVE, (payload: unknown) => {
    const parsed = studyRoomJoinPayloadSchema.safeParse(payload);
    if (parsed.success) {
      const roomChannel = `study_room:${parsed.data.roomId}`;
      removeUserFromRoomMedia(parsed.data.roomId, userId, socket.id);
      socket.leave(roomChannel);
      socket.to(roomChannel).emit(SOCKET_EVENTS.STUDY_ROOM_USER_LEFT, {
        roomId: parsed.data.roomId,
        userId,
      });
      logger.info(`User ${userId} left study room ${roomChannel}`);
    }
  });

  socket.on(
    SOCKET_EVENTS.STUDY_ROOM_MEDIA_JOIN,
    async (
      payload: { roomId?: string; audioEnabled?: boolean; videoEnabled?: boolean },
      ack?: SocketAck
    ) => {
      try {
        const parsed = studyRoomJoinPayloadSchema.safeParse({ roomId: payload?.roomId });
        if (!parsed.success) {
          ack?.({ success: false, error: 'Room ID required' });
          return;
        }
        const { roomId } = parsed.data;

        await authorizeStudyRoomAccess(userId, roomId, 'SIGNAL', {
          requireVerifiedEmail: true,
          requireActive: true,
        });

        if (!roomMediaParticipants.has(roomId)) {
          roomMediaParticipants.set(roomId, new Map());
        }
        const members = roomMediaParticipants.get(roomId)!;

        if (!members.has(userId) && members.size >= MAX_ROOM_MEDIA_PARTICIPANTS) {
          ack?.({
            success: false,
            error: `Media session is full (maximum ${MAX_ROOM_MEDIA_PARTICIPANTS} participants).`,
          });
          return;
        }

        const currentUser = await prisma.user.findUnique({
          where: { id: userId },
          select: { id: true, fullName: true, avatarUrl: true },
        });

        const member: RoomMediaMember = {
          userId,
          fullName: currentUser?.fullName || 'Student',
          avatarUrl: currentUser?.avatarUrl || null,
          socketId: socket.id,
          audioEnabled: payload?.audioEnabled !== false,
          videoEnabled: Boolean(payload?.videoEnabled),
          joinedAt: new Date().toISOString(),
        };
        members.set(userId, member);

        const roomChannel = `study_room:${roomId}`;
        socket.join(roomChannel);

        const participants = getPublicRoomMediaList(roomId);
        io.to(roomChannel).emit(SOCKET_EVENTS.STUDY_ROOM_MEDIA_STATE, {
          roomId,
          participants,
          maxParticipants: MAX_ROOM_MEDIA_PARTICIPANTS,
        });

        ack?.({
          success: true,
          participants,
          maxParticipants: MAX_ROOM_MEDIA_PARTICIPANTS,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unable to join media session';
        logger.error('Error handling study-room:media-join:', err);
        ack?.({ success: false, error: msg });
      }
    }
  );

  socket.on(SOCKET_EVENTS.STUDY_ROOM_MEDIA_LEAVE, (payload: unknown, ack?: SocketAck) => {
    const parsed = studyRoomJoinPayloadSchema.safeParse(payload);
    if (parsed.success) {
      removeUserFromRoomMedia(parsed.data.roomId, userId, socket.id);
    }
    ack?.({ success: true });
  });

  socket.on(
    SOCKET_EVENTS.STUDY_ROOM_MEDIA_STATE,
    async (
      payload: { roomId?: string; audioEnabled?: boolean; videoEnabled?: boolean },
      ack?: SocketAck
    ) => {
      try {
        const parsed = studyRoomJoinPayloadSchema.safeParse({ roomId: payload?.roomId });
        if (!parsed.success) {
          ack?.({ success: false, error: 'Room ID required' });
          return;
        }
        const { roomId } = parsed.data;
        const members = roomMediaParticipants.get(roomId);
        const existing = members?.get(userId);
        if (!existing || existing.socketId !== socket.id) {
          ack?.({ success: false, error: 'Not in room media session' });
          return;
        }
        if (typeof payload.audioEnabled === 'boolean') {
          existing.audioEnabled = payload.audioEnabled;
        }
        if (typeof payload.videoEnabled === 'boolean') {
          existing.videoEnabled = payload.videoEnabled;
        }
        io.to(`study_room:${roomId}`).emit(SOCKET_EVENTS.STUDY_ROOM_MEDIA_STATE, {
          roomId,
          participants: getPublicRoomMediaList(roomId),
          maxParticipants: MAX_ROOM_MEDIA_PARTICIPANTS,
        });
        ack?.({ success: true });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to update media state';
        ack?.({ success: false, error: msg });
      }
    }
  );

  socket.on(SOCKET_EVENTS.STUDY_ROOM_SIGNAL, async (payload: unknown, ack?: SocketAck) => {
    try {
      if (!socketRateLimiter.check(`${socket.id}:room_signal`, 60, 10000)) {
        ack?.({ success: false, error: 'Too many signaling events. Please slow down.' });
        return;
      }

      const parsed = studyRoomSignalPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ success: false, error: parsed.error.issues[0]?.message || 'Invalid signaling payload' });
        return;
      }

      const { roomId, targetUserId, signal } = parsed.data;
      if (targetUserId === userId) {
        ack?.({ success: false, error: 'Cannot signal self' });
        return;
      }

      const { room } = await authorizeStudyRoomAccess(userId, roomId, 'SIGNAL', {
        requireVerifiedEmail: true,
        requireActive: true,
      });

      const targetIsMember =
        room.creatorId === targetUserId ||
        (room.participants || []).some((p: { userId: string; leftAt: Date | null }) => p.userId === targetUserId && !p.leftAt);

      if (!targetIsMember) {
        ack?.({ success: false, error: 'Unauthorized: Target user is not an active room member' });
        return;
      }

      if (await isBlockedBetween(userId, targetUserId)) {
        ack?.({ success: false, error: 'Cannot send signal due to block restriction' });
        return;
      }

      io.to(`user:${targetUserId}`).emit(SOCKET_EVENTS.STUDY_ROOM_SIGNAL, {
        roomId,
        senderId: userId,
        signal,
      });
      ack?.({ success: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Signaling failed';
      logger.error('Error handling study-room:signal:', err);
      ack?.({ success: false, error: msg });
    }
  });

  socket.on(SOCKET_EVENTS.WHITEBOARD_INIT, async (payload: unknown, ack?: SocketAck) => {
    try {
      const parsed = whiteboardInitPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ success: false, error: parsed.error.issues[0]?.message || 'Room ID required' });
        return;
      }

      const { roomId, boardId } = parsed.data;
      const { role } = await authorizeStudyRoomAccess(userId, roomId, 'VIEW_BOARD', {
        requireVerifiedEmail: true,
        requireActive: false,
        boardId,
      });

      const { whiteboardSyncService } = await import('../../services/whiteboardSync.service.js');
      const board = await whiteboardSyncService.getOrCreateBoard(roomId, boardId);

      ack?.({
        success: true,
        roomId,
        boardId: board.boardId,
        elements: board.elements,
        version: board.version,
        role,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Whiteboard init failed';
      logger.error('Error handling whiteboard:init:', err);
      ack?.({ success: false, error: msg });
    }
  });

  socket.on(SOCKET_EVENTS.WHITEBOARD_DRAW_STEP, async (payload: unknown, ack?: SocketAck) => {
    try {
      if (!socketRateLimiter.check(`${socket.id}:wb_draw`, 240, 10000)) {
        ack?.({ success: false, error: 'Rate limit exceeded for whiteboard drawing' });
        return;
      }

      const parsed = whiteboardDrawStepPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ success: false, error: parsed.error.issues[0]?.message || 'Invalid whiteboard step payload' });
        return;
      }

      const { roomId, boardId, step } = parsed.data;
      const action = step.type === 'clear' ? 'CLEAR_BOARD' : 'EDIT_BOARD';
      const { role } = await authorizeStudyRoomAccess(userId, roomId, action, {
        requireVerifiedEmail: true,
        requireActive: true,
        boardId,
      });

      const { whiteboardSyncService } = await import('../../services/whiteboardSync.service.js');
      const result = await whiteboardSyncService.applyDrawStep(userId, roomId, boardId, step, role);

      if (!result.deduplicated) {
        socket.to(`study_room:${roomId}`).emit(SOCKET_EVENTS.WHITEBOARD_DRAW_STEP, {
          roomId,
          boardId,
          step,
          version: result.version,
        });
      }

      ack?.({ success: true, version: result.version });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Draw step failed';
      logger.error('Error handling whiteboard:draw-step:', err);
      ack?.({ success: false, error: msg });
    }
  });

  socket.on(SOCKET_EVENTS.WHITEBOARD_CURSOR, async (payload: unknown, ack?: SocketAck) => {
    try {
      if (!socketRateLimiter.check(`${socket.id}:wb_cursor`, 200, 2000)) {
        return;
      }

      const parsed = whiteboardCursorPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ success: false, error: 'Invalid cursor payload' });
        return;
      }

      const { roomId, x, y } = parsed.data;
      await authorizeStudyRoomAccess(userId, roomId, 'BROADCAST_CURSOR', {
        requireVerifiedEmail: true,
        requireActive: true,
      });

      socket.to(`study_room:${roomId}`).emit(SOCKET_EVENTS.WHITEBOARD_CURSOR, {
        roomId,
        userId,
        x,
        y,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Cursor broadcast denied';
      ack?.({ success: false, error: msg });
    }
  });

  socket.on(SOCKET_EVENTS.WHITEBOARD_CLEAR, async (payload: unknown, ack?: SocketAck) => {
    try {
      if (!socketRateLimiter.check(`${socket.id}:wb_clear`, 20, 10000)) {
        ack?.({ success: false, error: 'Rate limit exceeded for clearing whiteboard' });
        return;
      }

      const parsed = whiteboardClearPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ success: false, error: parsed.error.issues[0]?.message || 'Invalid clear payload' });
        return;
      }

      const { roomId, boardId } = parsed.data;
      const { role } = await authorizeStudyRoomAccess(userId, roomId, 'CLEAR_BOARD', {
        requireVerifiedEmail: true,
        requireActive: true,
        boardId,
      });

      const { whiteboardSyncService } = await import('../../services/whiteboardSync.service.js');
      const result = await whiteboardSyncService.applyDrawStep(
        userId,
        roomId,
        boardId,
        { type: 'clear' },
        role
      );

      socket.to(`study_room:${roomId}`).emit(SOCKET_EVENTS.WHITEBOARD_CLEAR, {
        roomId,
        boardId,
        version: result.version,
      });

      ack?.({ success: true, version: result.version });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Clear failed';
      logger.error('Error handling whiteboard:clear:', err);
      ack?.({ success: false, error: msg });
    }
  });

  socket.on(SOCKET_EVENTS.WHITEBOARD_SAVE, async (payload: unknown, ack?: SocketAck) => {
    try {
      if (!socketRateLimiter.check(`${socket.id}:wb_save`, 20, 60000)) {
        ack?.({ success: false, error: 'Rate limit exceeded for saving whiteboard' });
        return;
      }

      const parsed = whiteboardSavePayloadSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ success: false, error: parsed.error.issues[0]?.message || 'Invalid save payload' });
        return;
      }

      const { roomId, boardId, description } = parsed.data;
      const { role } = await authorizeStudyRoomAccess(userId, roomId, 'SAVE_BOARD', {
        requireVerifiedEmail: true,
        requireActive: true,
        boardId,
      });

      const { whiteboardSyncService } = await import('../../services/whiteboardSync.service.js');
      const result = await whiteboardSyncService.saveBoardNow(
        userId,
        roomId,
        boardId,
        description,
        role
      );

      io.to(`study_room:${roomId}`).emit(SOCKET_EVENTS.WHITEBOARD_SAVED, {
        roomId,
        boardId,
        version: result.version,
        savedAt: result.savedAt,
      });

      ack?.({ success: true, version: result.version, savedAt: result.savedAt });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Save failed';
      logger.error('Error handling whiteboard:save:', err);
      ack?.({ success: false, error: msg });
    }
  });
}
