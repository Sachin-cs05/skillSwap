import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateAccessToken } from '../src/utils/jwt.js';

describe('Phase 3 Task 3.3: Functional Workflows, Validation & Error Handling', () => {
  const alice = {
    id: 'wf-alice-1',
    email: 'wf.alice@example.com',
    fullName: 'Alice Workflow',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const bob = {
    id: 'wf-bob-1',
    email: 'wf.bob@example.com',
    fullName: 'Bob Workflow',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const charlie = {
    id: 'wf-charlie-1',
    email: 'wf.charlie@example.com',
    fullName: 'Charlie Workflow',
    isEmailVerified: true,
    avatarUrl: null,
  };

  const aliceToken = generateAccessToken({ userId: alice.id, email: alice.email });
  const bobToken = generateAccessToken({ userId: bob.id, email: bob.email });
  const charlieToken = generateAccessToken({ userId: charlie.id, email: charlie.email });

  beforeEach(() => {
    vi.restoreAllMocks();
    (vi.spyOn(prisma.user, 'findUnique') as any).mockImplementation(async ({ where }: any) => {
      if (where.id === alice.id) return alice;
      if (where.id === bob.id) return bob;
      if (where.id === charlie.id) return charlie;
      return null;
    });
    vi.spyOn(prisma.userBlock, 'findFirst').mockResolvedValue(null);
  });

  describe('Session Scheduling & State Transition Guards', () => {
    it('rejects invalid scheduling dates and short/excessive durations without mutating DB', async () => {
      const createSpy = vi.spyOn(prisma.learningSession, 'create');

      // 1. Non-date strings
      const invalidDateRes = await request(app)
        .post('/api/sessions')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({
          title: 'Invalid Date Session',
          topic: 'Algorithms',
          startTime: 'not-a-date',
          endTime: '2027-01-01T12:00:00Z',
          inviteeIds: [bob.id],
        });
      expect(invalidDateRes.status).toBe(400);

      // 2. Duration under 15 minutes
      const startSoon = new Date(Date.now() + 86_400_000);
      const endFiveMin = new Date(startSoon.getTime() + 5 * 60 * 1000);
      const tooShortRes = await request(app)
        .post('/api/sessions')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({
          title: 'Too Short Session',
          topic: 'Math',
          startTime: startSoon.toISOString(),
          endTime: endFiveMin.toISOString(),
          inviteeIds: [bob.id],
        });
      expect(tooShortRes.status).toBe(400);
      expect(tooShortRes.body.error.message).toMatch(/at least 15 minutes/i);

      // 3. Duration exceeding 8 hours (480 mins)
      const endNineHrs = new Date(startSoon.getTime() + 9 * 60 * 60 * 1000);
      const tooLongRes = await request(app)
        .post('/api/sessions')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({
          title: 'Too Long Session',
          topic: 'Physics',
          startTime: startSoon.toISOString(),
          endTime: endNineHrs.toISOString(),
          inviteeIds: [bob.id],
        });
      expect(tooLongRes.status).toBe(400);
      expect(tooLongRes.body.error.message).toMatch(/exceed 8 hours/i);

      expect(createSpy).not.toHaveBeenCalled();
    });

    it('rejects invalid session status transitions and unauthorized accept/cancel attempts', async () => {
      const updateSpy = vi.spyOn(prisma.learningSession, 'update');

      // Unauthorized user Charlie tries to accept Bob's invitation
      vi.spyOn(prisma.learningSession, 'findUnique').mockResolvedValue({
        id: 'sess-1',
        organizerId: alice.id,
        status: 'PENDING',
        startTime: new Date(Date.now() + 86_400_000),
        endTime: new Date(Date.now() + 90_000_000),
        participants: [
          { id: 'p-1', userId: alice.id, role: 'ORGANIZER', status: 'ACCEPTED' },
          { id: 'p-2', userId: bob.id, role: 'INVITEE', status: 'PENDING' },
        ],
      } as any);

      const outsiderAccept = await request(app)
        .post('/api/sessions/sess-1/accept')
        .set('Authorization', `Bearer ${charlieToken}`);
      expect(outsiderAccept.status).toBe(403);

      // Cannot complete a CANCELLED session
      vi.spyOn(prisma.learningSession, 'findUnique').mockResolvedValue({
        id: 'sess-cancelled',
        organizerId: alice.id,
        status: 'CANCELLED',
        startTime: new Date(Date.now() - 3600_000),
        endTime: new Date(Date.now() - 1800_000),
        participants: [
          { id: 'p-1', userId: alice.id, role: 'ORGANIZER', status: 'ACCEPTED' },
          { id: 'p-2', userId: bob.id, role: 'INVITEE', status: 'ACCEPTED' },
        ],
      } as any);

      const completeCancelled = await request(app)
        .post('/api/sessions/sess-cancelled/complete')
        .set('Authorization', `Bearer ${aliceToken}`);
      expect([400, 403]).toContain(completeCancelled.status);

      expect(updateSpy).not.toHaveBeenCalled();
    });
  });

  describe('Connection & Resource Validation Paths', () => {
    it('rejects duplicate pending connection requests cleanly with 400', async () => {
      const createSpy = vi.spyOn(prisma.friendRequest, 'create');
      vi.spyOn(prisma.friendship, 'findUnique').mockResolvedValue(null);
      (vi.spyOn(prisma.friendRequest, 'findUnique') as any).mockImplementation(async (args: any) => {
        const key = args?.where?.senderId_receiverId;
        if (key?.senderId === alice.id && key?.receiverId === bob.id) {
          return {
            id: 'req-dup-1',
            senderId: alice.id,
            receiverId: bob.id,
            status: 'PENDING',
          };
        }
        return null;
      });

      const res = await request(app)
        .post('/api/connections/requests')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ receiverId: bob.id });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('rejects invalid external link resource URLs and missing study room fields without mutating DB', async () => {
      const resCreateSpy = vi.spyOn(prisma.learningResource, 'create');
      const roomCreateSpy = vi.spyOn(prisma.studyRoom, 'create');

      const badUrlRes = await request(app)
        .post('/api/resources')
        .set('Authorization', `Bearer ${bobToken}`)
        .send({
          type: 'LINK',
          title: 'Invalid Protocol Link',
          url: 'ftp://insecure.example/file',
        });
      expect(badUrlRes.status).toBe(400);
      expect(badUrlRes.body.success).toBe(false);

      const emptyRoomRes = await request(app)
        .post('/api/study-rooms')
        .set('Authorization', `Bearer ${bobToken}`)
        .send({
          title: 'Study Circle',
          topic: '   ',
        });
      expect(emptyRoomRes.status).toBe(400);
      expect(emptyRoomRes.body.success).toBe(false);

      expect(resCreateSpy).not.toHaveBeenCalled();
      expect(roomCreateSpy).not.toHaveBeenCalled();
    });
  });
});
