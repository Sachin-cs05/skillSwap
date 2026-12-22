import type { Request, Response, NextFunction } from 'express';
import { HTTP_STATUS } from '@skillswap/shared';
import { sendError } from '../utils/apiResponse.js';
import { verifyAccessToken, verifyRefreshToken, generateAccessToken } from '../utils/jwt.js';
import { COOKIE_ACCESS_NAME, COOKIE_REFRESH_NAME, setAccessTokenCookie } from '../utils/cookies.js';
import { prisma } from '../config/prisma.js';
import { hashToken } from '../utils/security.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  sessionId?: string;
  isEmailVerified?: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

async function isSessionActive(sessionId: string, userId: string): Promise<boolean> {
  const session = await prisma.refreshSession.findUnique({
    where: { id: sessionId },
    select: { id: true, userId: true, isRevoked: true, expiresAt: true },
  });

  if (!session || session.userId !== userId || session.isRevoked) {
    return false;
  }

  return session.expiresAt > new Date();
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // 1. Try reading Access Token from Cookie or Bearer header
    let accessToken = req.cookies?.[COOKIE_ACCESS_NAME];
    const authHeader = req.headers.authorization;
    if (!accessToken && authHeader?.startsWith('Bearer ')) {
      accessToken = authHeader.substring(7);
    }

    if (accessToken) {
      const payload = verifyAccessToken(accessToken);
      if (payload) {
        if (payload.sessionId) {
          const active = await isSessionActive(payload.sessionId, payload.userId);
          if (!active) {
            sendError(
              res,
              HTTP_STATUS.UNAUTHORIZED,
              'SESSION_REVOKED',
              'Your session has expired. Please sign in again.'
            );
            return;
          }
        } else if (process.env.NODE_ENV !== 'test') {
          sendError(
            res,
            HTTP_STATUS.UNAUTHORIZED,
            'UNAUTHORIZED',
            'Your session has expired. Please sign in again.'
          );
          return;
        }

        req.user = {
          id: payload.userId,
          email: payload.email,
          sessionId: payload.sessionId,
        };
        next();
        return;
      }
    }

    // 2. Access token is missing or expired; try using Refresh Token from Cookie
    const refreshToken = req.cookies?.[COOKIE_REFRESH_NAME];
    if (refreshToken) {
      const refreshPayload = verifyRefreshToken(refreshToken);
      if (refreshPayload) {
        const hashed = hashToken(refreshToken);
        const session = refreshPayload.sessionId
          ? await prisma.refreshSession.findUnique({
              where: { id: refreshPayload.sessionId },
              include: { user: true },
            })
          : await prisma.refreshSession.findUnique({
              where: { hashedToken: hashed },
              include: { user: true },
            });

        if (
          session &&
          !session.isRevoked &&
          session.expiresAt > new Date() &&
          (!session.hashedToken || session.hashedToken === hashed)
        ) {
          // Refresh session is valid! Issue new session-bound access token
          const newAccessToken = generateAccessToken({
            userId: session.user.id,
            email: session.user.email,
            sessionId: session.id,
          });

          // Refresh the access cookie using centralized options
          setAccessTokenCookie(res, newAccessToken);

          req.user = {
            id: session.user.id,
            email: session.user.email,
            sessionId: session.id,
            isEmailVerified: session.user.isEmailVerified,
          };
          next();
          return;
        }
      }
    }

    sendError(
      res,
      HTTP_STATUS.UNAUTHORIZED,
      'UNAUTHORIZED',
      'Authentication required. Please log in to continue.'
    );
  } catch (error) {
    next(error);
  }
}

export async function requireVerifiedEmail(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      sendError(
        res,
        HTTP_STATUS.UNAUTHORIZED,
        'UNAUTHORIZED',
        'Authentication required. Please log in to continue.'
      );
      return;
    }

    if (req.user.isEmailVerified === true) {
      next();
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { isEmailVerified: true },
    });

    if (!user) {
      sendError(
        res,
        HTTP_STATUS.UNAUTHORIZED,
        'UNAUTHORIZED',
        'Authentication required. Please log in to continue.'
      );
      return;
    }

    if (!user.isEmailVerified) {
      sendError(
        res,
        HTTP_STATUS.FORBIDDEN,
        'EMAIL_VERIFICATION_REQUIRED',
        'Verify your email to continue.'
      );
      return;
    }

    req.user.isEmailVerified = true;
    next();
  } catch (error) {
    next(error);
  }
}

export async function optionalAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const accessToken =
      req.cookies?.[COOKIE_ACCESS_NAME] ||
      (authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : undefined);

    if (accessToken) {
      const payload = verifyAccessToken(accessToken);
      if (payload) {
        if (payload.sessionId) {
          const active = await isSessionActive(payload.sessionId, payload.userId);
          if (!active) {
            next();
            return;
          }
        } else if (process.env.NODE_ENV !== 'test') {
          next();
          return;
        }
        req.user = {
          id: payload.userId,
          email: payload.email,
          sessionId: payload.sessionId,
        };
      }
    }
    next();
  } catch {
    next();
  }
}
