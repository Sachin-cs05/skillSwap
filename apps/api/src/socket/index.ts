import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { logger } from '../utils/logger.js';
import { isAllowedOrigin } from '../middleware/csrf.js';
import { SOCKET_EVENTS } from '@skillswap/shared';
import { socketRateLimiter } from '../utils/socketRateLimit.js';
import { registerSocketAuthMiddleware, type AuthenticatedSocketData } from './auth.js';
import {
  clearTypingForSocket,
  emitPresenceUpdate,
  removeUserFromRoomMedia,
  roomMediaParticipants,
  sessionSockets,
  setSocketIO,
  socketTypingConversations,
  userSockets,
} from './state.js';
import { registerChatHandlers } from './handlers/chat.handler.js';
import { registerCallsHandlers } from './handlers/calls.handler.js';
import { registerCodeHandlers } from './handlers/code.handler.js';
import { registerStudyRoomHandlers } from './handlers/studyRoom.handler.js';

export {
  isUserOnline,
  getSocketIO,
  sendToUser,
  clearUserTypingInConversation,
  evictUserFromStudyRoom,
  notifyStudyRoomEnded,
  disconnectSessionSockets,
  disconnectUserSockets,
  evictUserFromCodeWorkspace,
  evictCodeWorkspaceSockets,
} from './state.js';
export type { AuthenticatedSocketData } from './auth.js';

export function initSocketIO(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || isAllowedOrigin(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`Origin ${origin} not allowed by CORS`));
        }
      },
      credentials: true,
      methods: ['GET', 'POST'],
    },
    pingTimeout: 20000,
    pingInterval: 25000,
  });

  setSocketIO(io);
  registerSocketAuthMiddleware(io);

  io.on('connection', (socket: Socket) => {
    const { userId, sessionId } = socket.data as AuthenticatedSocketData;
    logger.info(`Socket connected: ${socket.id} (user: ${userId})`);

    // Join personal user room for targeted notifications & calls
    socket.join(`user:${userId}`);
    if (sessionId) {
      if (!sessionSockets.has(sessionId)) {
        sessionSockets.set(sessionId, new Set());
      }
      sessionSockets.get(sessionId)!.add(socket.id);
    }

    // Track user sockets for multi-tab presence
    if (!userSockets.has(userId)) {
      userSockets.set(userId, new Set());
      void emitPresenceUpdate(userId, true, socket);
    }
    userSockets.get(userId)!.add(socket.id);

    socket.emit(SOCKET_EVENTS.PRESENCE_UPDATE, { userId, isOnline: true });

    // Register domain-specific Socket.IO handlers
    registerChatHandlers(socket, userId);
    registerCallsHandlers(socket, userId);
    registerCodeHandlers(io, socket, userId);
    registerStudyRoomHandlers(io, socket, userId);

    socket.on('disconnect', () => {
      logger.info(`Socket disconnected: ${socket.id} (user: ${userId})`);
      socketRateLimiter.clearPrefix(`${socket.id}:`);

      const activeTypingConvs = socketTypingConversations.get(socket.id);
      if (activeTypingConvs) {
        for (const convId of Array.from(activeTypingConvs)) {
          clearTypingForSocket(socket.id, userId, convId, true);
        }
      }

      for (const roomId of Array.from(roomMediaParticipants.keys())) {
        removeUserFromRoomMedia(roomId, userId, socket.id);
      }

      if (sessionId) {
        const sSockets = sessionSockets.get(sessionId);
        if (sSockets) {
          sSockets.delete(socket.id);
          if (sSockets.size === 0) {
            sessionSockets.delete(sessionId);
          }
        }
      }

      const sockets = userSockets.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          userSockets.delete(userId);
          void emitPresenceUpdate(userId, false, socket);
        }
      }
    });
  });

  return io;
}
