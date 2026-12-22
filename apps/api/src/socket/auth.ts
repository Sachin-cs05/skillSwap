import type { Server as SocketIOServer, Socket } from 'socket.io';
import { prisma } from '../config/prisma.js';
import { logger } from '../utils/logger.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { COOKIE_ACCESS_NAME } from '../utils/cookies.js';

export interface AuthenticatedSocketData {
  userId: string;
  email: string;
  sessionId?: string;
  isEmailVerified?: boolean;
}

export function parseCookie(cookieString: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieString) return cookies;

  for (const pair of cookieString.split(';')) {
    const [key, value] = pair.trim().split('=');
    if (key && value) {
      cookies[key] = decodeURIComponent(value);
    }
  }
  return cookies;
}

export async function isBlockedBetween(userA: string, userB: string): Promise<boolean> {
  const block = await prisma.userBlock.findFirst({
    where: {
      OR: [
        { blockerId: userA, blockedId: userB },
        { blockerId: userB, blockedId: userA },
      ],
    },
    select: { id: true },
  });
  return Boolean(block);
}

export async function ensureActiveSocketSession(socket: Socket): Promise<void> {
  const data = socket.data as AuthenticatedSocketData;
  if (!data.sessionId) {
    if (process.env.NODE_ENV !== 'test') {
      socket.disconnect(true);
      throw new Error('Your session has expired. Please sign in again.');
    }
    return;
  }

  const session = await prisma.refreshSession.findUnique({
    where: { id: data.sessionId },
    select: { userId: true, isRevoked: true, expiresAt: true },
  });

  if (
    !session ||
    session.isRevoked ||
    session.userId !== data.userId ||
    session.expiresAt <= new Date()
  ) {
    socket.disconnect(true);
    throw new Error('Your session has expired. Please sign in again.');
  }
}

export async function ensureSocketVerifiedAndActive(socket: Socket): Promise<void> {
  await ensureActiveSocketSession(socket);
  const data = socket.data as AuthenticatedSocketData;
  const user = await prisma.user.findUnique({
    where: { id: data.userId },
    select: { isEmailVerified: true },
  });
  if (!user) {
    socket.disconnect(true);
    throw new Error('Authentication error: User account not found');
  }
  if (!user.isEmailVerified) {
    throw new Error('Verify your email to continue.');
  }
}

export function registerSocketAuthMiddleware(io: SocketIOServer): void {
  io.use(async (socket: Socket, next) => {
    try {
      let token = socket.handshake.auth?.token as string | undefined;

      if (!token && socket.handshake.headers.cookie) {
        const cookies = parseCookie(socket.handshake.headers.cookie);
        token = cookies[COOKIE_ACCESS_NAME];
      }

      if (!token) {
        return next(new Error('Authentication error: Token missing'));
      }

      const payload = verifyAccessToken(token);
      if (!payload) {
        return next(new Error('Authentication error: Token invalid or expired'));
      }

      if (payload.sessionId) {
        const session = await prisma.refreshSession.findUnique({
          where: { id: payload.sessionId },
          select: { userId: true, isRevoked: true, expiresAt: true },
        });
        if (
          !session ||
          session.isRevoked ||
          session.userId !== payload.userId ||
          session.expiresAt <= new Date()
        ) {
          return next(new Error('Authentication error: Session revoked or expired'));
        }
      } else if (process.env.NODE_ENV !== 'test') {
        return next(new Error('Authentication error: Invalid token session'));
      }

      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: { id: true, email: true, isEmailVerified: true },
      });

      if (!user) {
        return next(new Error('Authentication error: User not found'));
      }

      (socket.data as AuthenticatedSocketData) = {
        userId: user.id,
        email: user.email,
        sessionId: payload.sessionId,
        isEmailVerified: user.isEmailVerified,
      };

      next();
    } catch (err) {
      logger.error('Socket authentication failure:', err);
      next(new Error('Authentication failed'));
    }
  });
}
