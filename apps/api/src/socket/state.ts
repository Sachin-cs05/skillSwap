import type { Server as SocketIOServer, Socket } from 'socket.io';
import { prisma } from '../config/prisma.js';
import { SOCKET_EVENTS } from '@skillswap/shared';

export type SocketAck = (res: Record<string, unknown>) => void;

export interface RoomMediaMember {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  socketId: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  joinedAt: string;
}

export const MAX_ROOM_MEDIA_PARTICIPANTS = Math.max(
  2,
  Math.min(8, Number.parseInt(process.env.MAX_ROOM_MEDIA_PARTICIPANTS || '4', 10) || 4)
);

const TYPING_TTL_MS = 5000;

let io: SocketIOServer | null = null;

export const userSockets = new Map<string, Set<string>>();
export const sessionSockets = new Map<string, Set<string>>();
export const roomMediaParticipants = new Map<string, Map<string, RoomMediaMember>>();
export const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();
export const socketTypingConversations = new Map<string, Set<string>>();

export function setSocketIO(server: SocketIOServer): void {
  io = server;
}

export function getSocketIO(): SocketIOServer | null {
  return io;
}

export function isUserOnline(userId: string): boolean {
  const sockets = userSockets.get(userId);
  return Boolean(sockets && sockets.size > 0);
}

export function sendToUser(userId: string, event: string, data: unknown): void {
  if (io) {
    io.to(`user:${userId}`).emit(event, data);
  }
}

export function clearTypingForSocket(
  socketId: string,
  userId: string,
  convId: string,
  emitStop = true
): void {
  const key = `${socketId}:${convId}`;
  const timer = typingTimers.get(key);
  if (timer) {
    clearTimeout(timer);
    typingTimers.delete(key);
  }
  const convSet = socketTypingConversations.get(socketId);
  if (convSet) {
    convSet.delete(convId);
    if (convSet.size === 0) {
      socketTypingConversations.delete(socketId);
    }
  }
  if (emitStop && io) {
    io.to(`conversation:${convId}`).except(socketId).emit(SOCKET_EVENTS.TYPING_STOP, {
      conversationId: convId,
      userId,
    });
  }
}

export function clearUserTypingInConversation(userId: string, convId: string): void {
  const sockets = userSockets.get(userId);
  if (!sockets) return;
  for (const socketId of sockets) {
    if (typingTimers.has(`${socketId}:${convId}`)) {
      clearTypingForSocket(socketId, userId, convId, true);
    }
  }
}

export async function emitPresenceUpdate(
  userId: string,
  isOnline: boolean,
  sourceSocket?: Socket
): Promise<void> {
  if (!io) return;

  if (isOnline) {
    try {
      const pref = await prisma.userPreference.findUnique({
        where: { userId },
        select: { showOnlineStatus: true },
      });
      if (pref?.showOnlineStatus === false) {
        return;
      }
    } catch {
      // Non-blocking
    }
  }

  const payload = isOnline
    ? { userId, isOnline: true }
    : { userId, isOnline: false, lastSeen: new Date().toISOString() };

  try {
    const blocks = await prisma.userBlock.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    });
    const blockedRooms = blocks.map((b) => `user:${b.blockerId === userId ? b.blockedId : b.blockerId}`);
    if (sourceSocket) {
      if (blockedRooms.length > 0) {
        sourceSocket.broadcast.except(blockedRooms).emit(SOCKET_EVENTS.PRESENCE_UPDATE, payload);
      } else {
        sourceSocket.broadcast.emit(SOCKET_EVENTS.PRESENCE_UPDATE, payload);
      }
    } else if (blockedRooms.length > 0) {
      io.except(blockedRooms).emit(SOCKET_EVENTS.PRESENCE_UPDATE, payload);
    } else {
      io.emit(SOCKET_EVENTS.PRESENCE_UPDATE, payload);
    }
  } catch {
    if (sourceSocket) {
      sourceSocket.broadcast.emit(SOCKET_EVENTS.PRESENCE_UPDATE, payload);
    } else {
      io.emit(SOCKET_EVENTS.PRESENCE_UPDATE, payload);
    }
  }
}

export function setTypingTimer(socketId: string, userId: string, convId: string): void {
  const key = `${socketId}:${convId}`;
  const existingTimer = typingTimers.get(key);
  if (existingTimer) clearTimeout(existingTimer);
  if (!socketTypingConversations.has(socketId)) {
    socketTypingConversations.set(socketId, new Set());
  }
  socketTypingConversations.get(socketId)!.add(convId);
  typingTimers.set(
    key,
    setTimeout(() => {
      clearTypingForSocket(socketId, userId, convId, true);
    }, TYPING_TTL_MS)
  );
}

export function getPublicRoomMediaList(roomId: string) {
  const members = roomMediaParticipants.get(roomId);
  if (!members) return [];
  return Array.from(members.values()).map(({ socketId: _s, ...rest }) => rest);
}

export function removeUserFromRoomMedia(
  roomId: string,
  userId: string,
  onlyIfSocketId?: string
): boolean {
  const members = roomMediaParticipants.get(roomId);
  if (!members) return false;
  const existing = members.get(userId);
  if (!existing) return false;
  if (onlyIfSocketId && existing.socketId !== onlyIfSocketId) return false;
  members.delete(userId);
  if (members.size === 0) {
    roomMediaParticipants.delete(roomId);
  }
  if (io) {
    io.to(`study_room:${roomId}`).emit(SOCKET_EVENTS.STUDY_ROOM_MEDIA_STATE, {
      roomId,
      participants: getPublicRoomMediaList(roomId),
      maxParticipants: MAX_ROOM_MEDIA_PARTICIPANTS,
    });
  }
  return true;
}

export function evictUserFromStudyRoom(roomId: string, targetUserId: string): void {
  if (!io) return;
  removeUserFromRoomMedia(roomId, targetUserId);
  const roomChannel = `study_room:${roomId}`;
  const targetSockets = userSockets.get(targetUserId);
  if (targetSockets) {
    for (const socketId of targetSockets) {
      const targetSocket = io.sockets.sockets.get(socketId);
      if (targetSocket && targetSocket.rooms.has(roomChannel)) {
        targetSocket.leave(roomChannel);
        targetSocket.emit(SOCKET_EVENTS.STUDY_ROOM_USER_LEFT, {
          roomId,
          userId: targetUserId,
          removed: true,
        });
      }
    }
  }
  io.to(roomChannel).emit(SOCKET_EVENTS.STUDY_ROOM_USER_LEFT, {
    roomId,
    userId: targetUserId,
  });
}

export function notifyStudyRoomEnded(roomId: string): void {
  if (!io) return;
  roomMediaParticipants.delete(roomId);
  const roomChannel = `study_room:${roomId}`;
  io.to(roomChannel).emit(SOCKET_EVENTS.STUDY_ROOM_ENDED, { roomId });
  io.in(roomChannel).socketsLeave(roomChannel);
}

export function disconnectSessionSockets(sessionId: string): void {
  if (!io || !sessionId) return;
  const ids = sessionSockets.get(sessionId);
  if (!ids) return;
  for (const socketId of Array.from(ids)) {
    const s = io.sockets.sockets.get(socketId);
    if (s) s.disconnect(true);
  }
  sessionSockets.delete(sessionId);
}

export function disconnectUserSockets(userId: string): void {
  if (!io || !userId) return;
  const ids = userSockets.get(userId);
  if (!ids) return;
  for (const socketId of Array.from(ids)) {
    const s = io.sockets.sockets.get(socketId);
    if (s) s.disconnect(true);
  }
}

export function evictUserFromCodeWorkspace(workspaceId: string, targetUserId: string): void {
  if (!io) return;
  const prefix = `code:${workspaceId}:`;
  const targetSockets = userSockets.get(targetUserId);
  if (!targetSockets) return;
  for (const socketId of targetSockets) {
    const targetSocket = io.sockets.sockets.get(socketId);
    if (!targetSocket) continue;
    for (const roomName of targetSocket.rooms) {
      if (roomName.startsWith(prefix)) {
        targetSocket.leave(roomName);
        targetSocket.emit(SOCKET_EVENTS.CODE_ERROR, {
          workspaceId,
          code: 'WORKSPACE_ACCESS_REVOKED',
          message: 'You do not have access to this workspace.',
        });
      }
    }
  }
}

export function evictCodeWorkspaceSockets(workspaceId: string): void {
  if (!io) return;
  const prefix = `code:${workspaceId}:`;
  for (const roomName of io.sockets.adapter.rooms.keys()) {
    if (roomName.startsWith(prefix)) {
      io.to(roomName).emit(SOCKET_EVENTS.CODE_ERROR, {
        workspaceId,
        code: 'WORKSPACE_DELETED',
        message: 'You do not have access to this workspace.',
      });
      io.in(roomName).socketsLeave(roomName);
    }
  }
}
