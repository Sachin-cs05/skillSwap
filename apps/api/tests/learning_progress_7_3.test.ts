import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateAccessToken } from '../src/utils/jwt.js';

describe('Task 7.3 — Learning Progress and Peer Feedback', () => {
  const alice = {
    id: '11111111-1111-4111-8111-111111111301',
    email: 'alice73@college.edu',
    fullName: 'Alice Progress',
    role: 'STUDENT',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const bob = {
    id: '22222222-2222-4222-8222-222222222302',
    email: 'bob73@college.edu',
    fullName: 'Bob Progress',
    role: 'STUDENT',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const outsider = {
    id: '33333333-3333-4333-8333-333333333303',
    email: 'outsider73@college.edu',
    fullName: 'Outsider',
    role: 'STUDENT',
    isEmailVerified: true,
    avatarUrl: null,
  };

  const tokenAlice = generateAccessToken({ userId: alice.id, email: alice.email });
  const tokenOutsider = generateAccessToken({ userId: outsider.id, email: outsider.email });

  beforeEach(() => {
    vi.restoreAllMocks();
    (vi.spyOn(prisma.user, 'findUnique') as any).mockImplementation(async ({ where }: any) => {
      if (where?.id === alice.id) return alice;
      if (where?.id === bob.id) return bob;
      if (where?.id === outsider.id) return outsider;
      return null;
    });
  });

  it('computes zero-progress and accurate completed milestone percentages', async () => {
    vi.spyOn(prisma.learningMilestone, 'findMany').mockResolvedValueOnce([]);
    vi.spyOn(prisma.sessionOutcome, 'findMany').mockResolvedValueOnce([]);
    vi.spyOn(prisma.learningSession, 'count').mockResolvedValueOnce(0);

    const zeroRes = await request(app)
      .get('/api/progress/summary')
      .set('Authorization', `Bearer ${tokenAlice}`);
    expect(zeroRes.status).toBe(200);
    expect(zeroRes.body.data.progressPercent).toBe(0);
    expect(zeroRes.body.data.totalMilestones).toBe(0);

    vi.spyOn(prisma.learningMilestone, 'findMany').mockResolvedValueOnce([
      {
        id: 'm1',
        userId: alice.id,
        title: 'Arrays',
        status: 'COMPLETED',
        completedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'm2',
        userId: alice.id,
        title: 'Graphs',
        status: 'IN_PROGRESS',
        completedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ] as any);
    vi.spyOn(prisma.sessionOutcome, 'findMany').mockResolvedValueOnce([]);
    vi.spyOn(prisma.learningSession, 'count').mockResolvedValueOnce(2);

    const halfRes = await request(app)
      .get('/api/progress/summary')
      .set('Authorization', `Bearer ${tokenAlice}`);
    expect(halfRes.status).toBe(200);
    expect(halfRes.body.data.progressPercent).toBe(50);
    expect(halfRes.body.data.completedMilestones).toBe(1);
    expect(halfRes.body.data.completedSessionsCount).toBe(2);
  });

  it('rejects outcomes on non-completed sessions and upserts on completed sessions', async () => {
    vi.spyOn(prisma.learningSession, 'findUnique').mockResolvedValueOnce({
      id: 'sess-pending',
      organizerId: alice.id,
      status: 'ACCEPTED',
      participants: [{ userId: alice.id, status: 'ACCEPTED' }],
    } as any);

    const notDoneRes = await request(app)
      .put('/api/progress/sessions/sess-pending/outcomes')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({ topicsCovered: 'Trees' });
    expect(notDoneRes.status).toBe(400);

    vi.spyOn(prisma.learningSession, 'findUnique').mockResolvedValueOnce({
      id: 'sess-done',
      organizerId: alice.id,
      status: 'COMPLETED',
      participants: [{ userId: alice.id, status: 'ACCEPTED' }],
    } as any);
    vi.spyOn(prisma.sessionOutcome, 'upsert').mockResolvedValueOnce({
      id: 'out-1',
      sessionId: 'sess-done',
      userId: alice.id,
      topicsCovered: 'Binary Search Trees',
      nextSteps: 'Solve 5 AVL problems',
      createdAt: new Date(),
      updatedAt: new Date(),
    } as any);

    const okRes = await request(app)
      .put('/api/progress/sessions/sess-done/outcomes')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({ topicsCovered: 'Binary Search Trees', nextSteps: 'Solve 5 AVL problems' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.topicsCovered).toBe('Binary Search Trees');
  });

  it('enforces self-review prevention, duplicate feedback prevention, and private access', async () => {
    const completedSession = {
      id: 'sess-fb-1',
      organizerId: alice.id,
      status: 'COMPLETED',
      participants: [
        { userId: alice.id, status: 'ACCEPTED' },
        { userId: bob.id, status: 'ACCEPTED' },
      ],
    };
    vi.spyOn(prisma.learningSession, 'findUnique').mockResolvedValue(completedSession as any);

    // Self-review rejected
    const selfRes = await request(app)
      .post('/api/progress/sessions/sess-fb-1/feedback')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({
        revieweeId: alice.id,
        clarityRating: 5,
        preparationRating: 5,
        communicationRating: 5,
        collaborationRating: 5,
        overallRating: 5,
      });
    expect(selfRes.status).toBe(400);

    // Outsider rejected
    const outsiderRes = await request(app)
      .get('/api/progress/sessions/sess-fb-1/feedback')
      .set('Authorization', `Bearer ${tokenOutsider}`);
    expect(outsiderRes.status).toBe(403);

    // Duplicate feedback rejected
    vi.spyOn(prisma.sessionFeedback, 'findUnique').mockResolvedValueOnce({ id: 'fb-existing' } as any);
    const dupRes = await request(app)
      .post('/api/progress/sessions/sess-fb-1/feedback')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({
        revieweeId: bob.id,
        clarityRating: 5,
        preparationRating: 4,
        communicationRating: 5,
        collaborationRating: 5,
        overallRating: 5,
      });
    expect(dupRes.status).toBe(409);

    // Valid feedback submission
    vi.spyOn(prisma.sessionFeedback, 'findUnique').mockResolvedValueOnce(null);
    vi.spyOn(prisma.sessionFeedback, 'create').mockResolvedValueOnce({
      id: 'fb-new',
      sessionId: 'sess-fb-1',
      reviewerId: alice.id,
      revieweeId: bob.id,
      clarityRating: 5,
      preparationRating: 4,
      communicationRating: 5,
      collaborationRating: 5,
      overallRating: 5,
      comment: 'Very clear explanation!',
      createdAt: new Date(),
      reviewer: alice,
      reviewee: bob,
    } as any);

    const validRes = await request(app)
      .post('/api/progress/sessions/sess-fb-1/feedback')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({
        revieweeId: bob.id,
        clarityRating: 5,
        preparationRating: 4,
        communicationRating: 5,
        collaborationRating: 5,
        overallRating: 5,
        comment: 'Very clear explanation!',
      });
    expect(validRes.status).toBe(201);
    expect(validRes.body.data.overallRating).toBe(5);
  });
});
