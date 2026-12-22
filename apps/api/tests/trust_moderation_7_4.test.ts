import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateAccessToken } from '../src/utils/jwt.js';
import { hashPassword } from '../src/utils/security.js';

describe('Task 7.4 — Trust, Privacy, Moderation, and Account Deletion', () => {
  const alice = {
    id: '11111111-1111-4111-8111-111111111401',
    email: 'alice74@college.edu',
    fullName: 'Alice Trust',
    role: 'STUDENT',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const bob = {
    id: '22222222-2222-4222-8222-222222222402',
    email: 'bob74@college.edu',
    fullName: 'Bob Target',
    role: 'STUDENT',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const moderator = {
    id: '33333333-3333-4333-8333-333333333403',
    email: 'mod74@college.edu',
    fullName: 'Moderator One',
    role: 'MODERATOR',
    isEmailVerified: true,
    avatarUrl: null,
  };

  const tokenAlice = generateAccessToken({ userId: alice.id, email: alice.email });
  const tokenMod = generateAccessToken({ userId: moderator.id, email: moderator.email });

  beforeEach(() => {
    vi.restoreAllMocks();
    (vi.spyOn(prisma.user, 'findUnique') as any).mockImplementation(async ({ where }: any) => {
      if (where?.id === alice.id) return alice;
      if (where?.id === bob.id) return bob;
      if (where?.id === moderator.id) return moderator;
      return null;
    });
  });

  it('allows valid profile reports, rejects duplicate reports, and rejects unauthorized private resource reports', async () => {
    vi.spyOn(prisma.report, 'findUnique').mockResolvedValueOnce(null);
    vi.spyOn(prisma.report, 'create').mockResolvedValueOnce({
      id: 'rep-1',
      reporterId: alice.id,
      targetType: 'PROFILE',
      targetId: bob.id,
      category: 'HARASSMENT',
      description: 'Inappropriate messages',
      status: 'PENDING',
      reviewerId: null,
      resolutionNotes: null,
      resolvedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as any);

    const createRes = await request(app)
      .post('/api/trust/reports')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({
        targetType: 'PROFILE',
        targetId: bob.id,
        category: 'HARASSMENT',
        description: 'Inappropriate messages',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.status).toBe('PENDING');

    // Duplicate report rejected
    vi.spyOn(prisma.report, 'findUnique').mockResolvedValueOnce({ id: 'rep-1' } as any);
    const dupRes = await request(app)
      .post('/api/trust/reports')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({
        targetType: 'PROFILE',
        targetId: bob.id,
        category: 'SPAM',
      });
    expect(dupRes.status).toBe(409);

    // Private resource belonging to Bob cannot be reported by Alice if she has no access
    vi.spyOn(prisma.learningResource, 'findUnique').mockResolvedValueOnce({
      id: 'res-priv-1',
      creatorId: bob.id,
      targetUserId: moderator.id,
      isPrivate: true,
    } as any);
    const privRes = await request(app)
      .post('/api/trust/reports')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({
        targetType: 'RESOURCE',
        targetId: 'res-priv-1',
        category: 'PRIVACY',
      });
    expect(privRes.status).toBe(403);
  });

  it('blocks ordinary students from moderation endpoints and allows moderators to resolve reports', async () => {
    const studentModAttempt = await request(app)
      .get('/api/trust/moderation/reports')
      .set('Authorization', `Bearer ${tokenAlice}`);
    expect(studentModAttempt.status).toBe(403);

    vi.spyOn(prisma.report, 'findMany').mockResolvedValueOnce([
      {
        id: 'rep-1',
        reporterId: alice.id,
        targetType: 'PROFILE',
        targetId: bob.id,
        category: 'HARASSMENT',
        description: 'Details',
        status: 'PENDING',
        reviewerId: null,
        resolutionNotes: null,
        resolvedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ] as any);

    const modListRes = await request(app)
      .get('/api/trust/moderation/reports')
      .set('Authorization', `Bearer ${tokenMod}`);
    expect(modListRes.status).toBe(200);
    expect(modListRes.body.data).toHaveLength(1);

    vi.spyOn(prisma.report, 'findUnique').mockResolvedValueOnce({
      id: 'rep-1',
      status: 'PENDING',
      resolutionNotes: null,
      resolvedAt: null,
    } as any);
    vi.spyOn(prisma.report, 'update').mockResolvedValueOnce({
      id: 'rep-1',
      reporterId: alice.id,
      targetType: 'PROFILE',
      targetId: bob.id,
      category: 'HARASSMENT',
      description: 'Details',
      status: 'RESOLVED',
      reviewerId: moderator.id,
      resolutionNotes: 'Warning issued',
      resolvedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    } as any);

    const resolveRes = await request(app)
      .patch('/api/trust/moderation/reports/rep-1')
      .set('Authorization', `Bearer ${tokenMod}`)
      .send({ status: 'RESOLVED', resolutionNotes: 'Warning issued' });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.status).toBe('RESOLVED');
    expect(resolveRes.body.data.reviewerId).toBe(moderator.id);
  });

  it('enforces privacy settings and safe password-verified account deletion', async () => {
    vi.spyOn(prisma.userPreference, 'upsert').mockResolvedValueOnce({
      discoverable: false,
      showOnlineStatus: false,
    } as any);

    const privRes = await request(app)
      .put('/api/trust/privacy')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({ discoverable: false, showOnlineStatus: false });
    expect(privRes.status).toBe(200);
    expect(privRes.body.data.discoverable).toBe(false);

    const realHash = await hashPassword('CorrectPass123!');
    (vi.spyOn(prisma.user, 'findUnique') as any).mockResolvedValue({
      ...alice,
      passwordHash: realHash,
    });

    // Wrong password rejected
    const badDel = await request(app)
      .post('/api/trust/account/delete')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({ password: 'WrongPassword!', confirmation: 'DELETE' });
    expect(badDel.status).toBe(401);

    // Valid password deletes user & revokes sessions
    const deleteSessionSpy = vi.fn().mockResolvedValue({ count: 2 });
    const deleteUserSpy = vi.fn().mockResolvedValue(alice);
    vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: any) => {
      return cb({
        refreshSession: { deleteMany: deleteSessionSpy },
        user: { delete: deleteUserSpy },
      });
    });

    const okDel = await request(app)
      .post('/api/trust/account/delete')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({ password: 'CorrectPass123!', confirmation: 'DELETE' });
    expect(okDel.status).toBe(200);
    expect(deleteSessionSpy).toHaveBeenCalledWith({ where: { userId: alice.id } });
    expect(deleteUserSpy).toHaveBeenCalledWith({ where: { id: alice.id } });
  });
});
