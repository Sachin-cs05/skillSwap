import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { env } from '../src/config/env.js';
import { generateAccessToken } from '../src/utils/jwt.js';
import { getIceServers } from '../src/services/call.service.js';

describe('WebRTC TURN & ICE Configuration Security Regression', () => {
  const verifiedUser = { userId: 'turn-user-1', email: 'turn1@skillswap.edu' };
  const unverifiedUser = { userId: 'turn-user-unverified', email: 'unverified@skillswap.edu' };
  const outsiderUser = { userId: 'turn-outsider-3', email: 'outsider@skillswap.edu' };

  const verifiedToken = generateAccessToken(verifiedUser);
  const unverifiedToken = generateAccessToken(unverifiedUser);
  const outsiderToken = generateAccessToken(outsiderUser);

  const originalTurnServer = env.TURN_SERVER;
  const originalTurnUsername = env.TURN_USERNAME;
  const originalTurnCredential = env.TURN_CREDENTIAL;

  afterEach(() => {
    (env as { TURN_SERVER?: string }).TURN_SERVER = originalTurnServer;
    (env as { TURN_USERNAME?: string }).TURN_USERNAME = originalTurnUsername;
    (env as { TURN_CREDENTIAL?: string }).TURN_CREDENTIAL = originalTurnCredential;
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests to GET /api/calls/config with 401', async () => {
    const res = await request(app).get('/api/calls/config');
    expect(res.status).toBe(401);
    expect(JSON.stringify(res.body)).not.toContain('synthetic-turn-secret');
  });

  it('rejects unverified-email users from GET /api/calls/config with 403', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ isEmailVerified: false } as any);

    const res = await request(app)
      .get('/api/calls/config')
      .set('Authorization', `Bearer ${unverifiedToken}`);

    expect(res.status).toBe(403);
  });

  it('returns configured STUN and TURN servers for verified authenticated users', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ isEmailVerified: true } as any);
    (env as { TURN_SERVER?: string }).TURN_SERVER = 'turns:turn.example.test:443';
    (env as { TURN_USERNAME?: string }).TURN_USERNAME = 'synthetic-turn-user';
    (env as { TURN_CREDENTIAL?: string }).TURN_CREDENTIAL = 'synthetic-turn-secret';

    const res = await request(app)
      .get('/api/calls/config')
      .set('Authorization', `Bearer ${verifiedToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const servers = res.body.data?.iceServers;
    expect(Array.isArray(servers)).toBe(true);
    expect(servers.length).toBeGreaterThanOrEqual(2);

    const turnEntry = servers.find((s: { urls: string | string[] }) =>
      Array.isArray(s.urls)
        ? s.urls.some((u) => u.startsWith('turn'))
        : typeof s.urls === 'string' && s.urls.startsWith('turn')
    );
    expect(turnEntry).toEqual({
      urls: 'turns:turn.example.test:443',
      username: 'synthetic-turn-user',
      credential: 'synthetic-turn-secret',
    });
  });

  it('supports comma-separated TURN_SERVER URLs in getIceServers()', () => {
    (env as { TURN_SERVER?: string }).TURN_SERVER =
      'turn:relay.example.test:80, turns:relay.example.test:443?transport=tcp';
    (env as { TURN_USERNAME?: string }).TURN_USERNAME = 'synthetic-user';
    (env as { TURN_CREDENTIAL?: string }).TURN_CREDENTIAL = 'synthetic-cred';

    const servers = getIceServers();
    const turnEntry = servers.find((s) => Array.isArray(s.urls) && s.urls.some((u) => u.startsWith('turn')));
    expect(turnEntry).toEqual({
      urls: ['turn:relay.example.test:80', 'turns:relay.example.test:443?transport=tcp'],
      username: 'synthetic-user',
      credential: 'synthetic-cred',
    });
  });

  it('enforces call participant authorization and state transitions on call termination/failure', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ isEmailVerified: true } as any);
    vi.spyOn(prisma.callSession, 'findUnique').mockResolvedValue({
      id: 'call-turn-1',
      callerId: verifiedUser.userId,
      receiverId: 'turn-user-2',
      type: 'VIDEO',
      status: 'ACCEPTED',
      startedAt: new Date(),
      endedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as any);

    const forbiddenRes = await request(app)
      .post('/api/calls/call-turn-1/end')
      .set('Authorization', `Bearer ${outsiderToken}`);
    expect(forbiddenRes.status).toBe(403);

    vi.spyOn(prisma.callSession, 'update').mockResolvedValue({
      id: 'call-turn-1',
      callerId: verifiedUser.userId,
      receiverId: 'turn-user-2',
      type: 'VIDEO',
      status: 'FAILED',
      startedAt: new Date(),
      endedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    } as any);

    const failRes = await request(app)
      .patch('/api/calls/call-turn-1/status')
      .set('Authorization', `Bearer ${verifiedToken}`)
      .send({ status: 'FAILED' });
    expect(failRes.status).toBe(200);
    expect(failRes.body.data.status).toBe('FAILED');
  });
});
