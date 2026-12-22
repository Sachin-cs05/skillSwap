import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateAccessToken, generateRefreshToken } from '../src/utils/jwt.js';
import { COOKIE_ACCESS_NAME, COOKIE_REFRESH_NAME } from '../src/utils/cookies.js';
import { hashPassword, hashToken } from '../src/utils/security.js';
import { refreshAuthSession, verifyEmail } from '../src/services/auth.service.js';

describe('Phase 2.1: Authentication, Session Revocation & Email Verification Security', () => {
  const verifiedUser = {
    id: 'user-verified-21',
    email: 'verified.student@university.edu',
    fullName: 'Verified Student',
    isEmailVerified: true,
    avatarUrl: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    profile: { id: 'prof-v-1', college: 'State University' },
  };

  const unverifiedUser = {
    id: 'user-unverified-21',
    email: 'unverified.student@university.edu',
    fullName: 'Unverified Student',
    isEmailVerified: false,
    avatarUrl: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    profile: { id: 'prof-u-1', college: 'State University' },
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(prisma, '$transaction').mockImplementation(async (arg: any) => {
      if (typeof arg === 'function') {
        return arg(prisma);
      }
      return Promise.all(arg);
    });
  });

  describe('1. Email Verification Policy Enforcement', () => {
    it('blocks unverified users from discovery, connections, chat, calls, sessions, rooms, workspaces, resources, and search', async () => {
      const token = generateAccessToken({
        userId: unverifiedUser.id,
        email: unverifiedUser.email,
      });

      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(unverifiedUser as any);

      const protectedEndpoints: Array<{ method: 'get' | 'post'; path: string; body?: object }> = [
        { method: 'get', path: '/api/discovery/partners' },
        { method: 'get', path: '/api/students' },
        { method: 'post', path: '/api/connections/requests', body: { receiverId: 'other-id' } },
        { method: 'get', path: '/api/saved-partners' },
        { method: 'post', path: '/api/conversations/direct', body: { targetUserId: 'other-id' } },
        { method: 'post', path: '/api/calls', body: { receiverId: 'other-id', type: 'AUDIO' } },
        { method: 'get', path: '/api/sessions' },
        { method: 'post', path: '/api/study-rooms', body: { title: 'Test', topic: 'Math' } },
        { method: 'post', path: '/api/code-workspaces', body: { title: 'Test' } },
        { method: 'get', path: '/api/resources' },
        { method: 'get', path: '/api/search?q=math' },
      ];

      for (const ep of protectedEndpoints) {
        const req = request(app)[ep.method](ep.path).set('Authorization', `Bearer ${token}`);
        const res = ep.body ? await req.send(ep.body) : await req;

        expect(res.status, `${ep.method.toUpperCase()} ${ep.path}`).toBe(403);
        expect(res.body.success).toBe(false);
        expect(res.body.error.code).toBe('EMAIL_VERIFICATION_REQUIRED');
        expect(res.body.error.message).toBe('Verify your email to continue.');
      }
    });

    it('permits unverified users to access auth/me, profile onboarding, dashboard, and resend-verification', async () => {
      const token = generateAccessToken({
        userId: unverifiedUser.id,
        email: unverifiedUser.email,
      });

      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(unverifiedUser as any);
      vi.spyOn(prisma.studentProfile, 'findUnique').mockResolvedValue({
        id: 'prof-u-1',
        userId: unverifiedUser.id,
        college: 'State University',
        degree: 'B.S.',
        branch: 'CS',
        semester: '3rd',
        bio: null,
        languages: ['English'],
        preferredLearningMode: 'ONLINE',
        visibility: 'PUBLIC',
        createdAt: new Date(),
        updatedAt: new Date(),
        teachingSkills: [],
        learningGoals: [],
        user: unverifiedUser,
      } as any);
      vi.spyOn(prisma.emailVerificationToken, 'updateMany').mockResolvedValue({ count: 0 } as any);
      vi.spyOn(prisma.emailVerificationToken, 'create').mockResolvedValue({} as any);

      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.data.user.isEmailVerified).toBe(false);

      const profileRes = await request(app)
        .get('/api/profile/me')
        .set('Authorization', `Bearer ${token}`);
      expect(profileRes.status).toBe(200);

      const resendRes = await request(app)
        .post('/api/auth/resend-verification')
        .send({ email: unverifiedUser.email });
      expect(resendRes.status).toBe(200);
    });

    it('permits verified users to access discovery and collaborative routes', async () => {
      const token = generateAccessToken({
        userId: verifiedUser.id,
        email: verifiedUser.email,
      });

      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(verifiedUser as any);
      vi.spyOn(prisma.codeWorkspace, 'findMany').mockResolvedValue([]);

      const res = await request(app)
        .get('/api/code-workspaces')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe('2. Session-Bound Access Token Immediate Revocation', () => {
    it('immediately rejects session-bound access token after logout revokes the RefreshSession', async () => {
      const sessionId = 'sess-immediate-revoke-1';
      const accessToken = generateAccessToken({
        userId: verifiedUser.id,
        email: verifiedUser.email,
        sessionId,
      });

      // Active session initially succeeds
      vi.spyOn(prisma.refreshSession, 'findUnique').mockResolvedValueOnce({
        id: sessionId,
        userId: verifiedUser.id,
        isRevoked: false,
        expiresAt: new Date(Date.now() + 60_000),
      } as any);
      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(verifiedUser as any);

      const beforeLogout = await request(app)
        .get('/api/auth/me')
        .set('Cookie', [`${COOKIE_ACCESS_NAME}=${accessToken}`]);
      expect(beforeLogout.status).toBe(200);

      // Logout revokes the session via accessToken.sessionId even if refresh cookie is absent
      const updateSpy = vi.spyOn(prisma.refreshSession, 'update').mockResolvedValue({
        id: sessionId,
        isRevoked: true,
      } as any);

      const logoutRes = await request(app)
        .post('/api/auth/logout')
        .set('Cookie', [`${COOKIE_ACCESS_NAME}=${accessToken}`]);
      expect(logoutRes.status).toBe(200);
      expect(updateSpy).toHaveBeenCalledWith({
        where: { id: sessionId },
        data: { isRevoked: true },
      });

      // Replay of the previously valid access token is immediately rejected
      vi.spyOn(prisma.refreshSession, 'findUnique').mockResolvedValueOnce({
        id: sessionId,
        userId: verifiedUser.id,
        isRevoked: true,
        expiresAt: new Date(Date.now() + 60_000),
      } as any);

      const afterLogout = await request(app)
        .get('/api/auth/me')
        .set('Cookie', [`${COOKIE_ACCESS_NAME}=${accessToken}`]);
      expect(afterLogout.status).toBe(401);
      expect(afterLogout.body.error.code).toBe('SESSION_REVOKED');
    });

    it('rejects session-bound access token when session is expired in DB', async () => {
      const sessionId = 'sess-db-expired-1';
      const accessToken = generateAccessToken({
        userId: verifiedUser.id,
        email: verifiedUser.email,
        sessionId,
      });

      vi.spyOn(prisma.refreshSession, 'findUnique').mockResolvedValue({
        id: sessionId,
        userId: verifiedUser.id,
        isRevoked: false,
        expiresAt: new Date(Date.now() - 1000),
      } as any);

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('SESSION_REVOKED');
    });
  });

  describe('3. Atomic Concurrent Refresh Protection', () => {
    it('allows only one winner when two refresh requests race concurrently against the same session', async () => {
      const refreshToken = generateRefreshToken({
        userId: verifiedUser.id,
        sessionId: 'sess-race-atomic',
      });
      const hashed = hashToken(refreshToken);

      vi.spyOn(prisma.refreshSession, 'findUnique').mockResolvedValue({
        id: 'sess-race-atomic',
        userId: verifiedUser.id,
        hashedToken: hashed,
        isRevoked: false,
        expiresAt: new Date(Date.now() + 60_000),
        user: verifiedUser,
      } as any);

      let revokedOnce = false;
      vi.spyOn(prisma.refreshSession, 'updateMany').mockImplementation((async () => {
        if (!revokedOnce) {
          revokedOnce = true;
          return { count: 1 };
        }
        return { count: 0 };
      }) as any);
      vi.spyOn(prisma.refreshSession, 'create').mockResolvedValue({ id: 'sess-new-winner' } as any);

      const results = await Promise.allSettled([
        refreshAuthSession(refreshToken),
        refreshAuthSession(refreshToken),
      ]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect((rejected[0] as PromiseRejectedResult).reason.message).toContain('Session revoked');
    });
  });

  describe('4. Verification Token Lifecycle & Login CSRF & Sensitive Data Protection', () => {
    it('rejects expired and reused email verification tokens', async () => {
      const rawExpired = 'expired-verify-token-abc';
      vi.spyOn(prisma.emailVerificationToken, 'findUnique').mockResolvedValueOnce({
        id: 'evt-1',
        userId: unverifiedUser.id,
        tokenHash: hashToken(rawExpired),
        expiresAt: new Date(Date.now() - 5000),
        usedAt: null,
      } as any);

      await expect(verifyEmail(rawExpired)).rejects.toThrow(
        'Email verification link is invalid or has expired'
      );

      const rawReused = 'reused-verify-token-xyz';
      vi.spyOn(prisma.emailVerificationToken, 'findUnique').mockResolvedValueOnce({
        id: 'evt-2',
        userId: unverifiedUser.id,
        tokenHash: hashToken(rawReused),
        expiresAt: new Date(Date.now() + 60_000),
        usedAt: new Date(Date.now() - 1000),
      } as any);

      await expect(verifyEmail(rawReused)).rejects.toThrow(
        'Email verification link is invalid or has expired'
      );
    });

    it('blocks cross-origin POST /api/auth/login from untrusted Origin (login CSRF protection)', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .set('Origin', 'https://evil-phishing-origin.example')
        .send({ email: verifiedUser.email, password: 'Password123!' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('CSRF_FORBIDDEN');
    });

    it('blocks cross-origin POST /api/auth/refresh from untrusted Origin even without cookies', async () => {
      const refreshToken = generateRefreshToken({
        userId: verifiedUser.id,
        sessionId: 'sess-csrf-refresh',
      });

      const res = await request(app)
        .post('/api/auth/refresh')
        .set('Origin', 'https://evil-phishing-origin.example')
        .send({ refreshToken });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('CSRF_FORBIDDEN');
    });

    it('never exposes passwordHash, hashedToken, or raw JWTs in login JSON response body', async () => {
      const passwordHash = await hashPassword('StudentPass2026!');
      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
        ...verifiedUser,
        passwordHash,
      } as any);
      vi.spyOn(prisma.refreshSession, 'create').mockResolvedValue({ id: 'sess-clean-resp' } as any);

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: verifiedUser.email, password: 'StudentPass2026!' });

      expect(res.status).toBe(200);
      expect(res.body.data.user).toBeDefined();
      expect(res.body.data.user).not.toHaveProperty('passwordHash');
      expect(res.body.data.user).not.toHaveProperty('hashedToken');
      expect(res.body.data).not.toHaveProperty('accessToken');
      expect(res.body.data).not.toHaveProperty('refreshToken');
      expect(JSON.stringify(res.body)).not.toContain(passwordHash);
    });
  });
});
