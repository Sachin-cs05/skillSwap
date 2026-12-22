import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateAccessToken } from '../src/utils/jwt.js';

describe('Task 7.1 — Structured Skill Exchange System', () => {
  const alice = {
    id: '11111111-1111-4111-8111-111111111101',
    email: 'alice71@college.edu',
    fullName: 'Alice Exchange',
    role: 'STUDENT',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const bob = {
    id: '22222222-2222-4222-8222-222222222202',
    email: 'bob71@college.edu',
    fullName: 'Bob Exchange',
    role: 'STUDENT',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const charlie = {
    id: '33333333-3333-4333-8333-333333333303',
    email: 'charlie71@college.edu',
    fullName: 'Charlie Outsider',
    role: 'STUDENT',
    isEmailVerified: true,
    avatarUrl: null,
  };

  const tokenAlice = generateAccessToken({ userId: alice.id, email: alice.email });
  const tokenBob = generateAccessToken({ userId: bob.id, email: bob.email });
  const tokenCharlie = generateAccessToken({ userId: charlie.id, email: charlie.email });

  const skillReact = { id: 'skill-react-1', name: 'React' };
  const skillDsa = { id: 'skill-dsa-2', name: 'Data Structures' };
  const futureDate = new Date(Date.now() + 48 * 60 * 60 * 1000);

  beforeEach(() => {
    vi.restoreAllMocks();
    (vi.spyOn(prisma.user, 'findUnique') as any).mockImplementation(async ({ where }: any) => {
      if (where?.id === alice.id) return alice;
      if (where?.id === bob.id) return bob;
      if (where?.id === charlie.id) return charlie;
      return null;
    });
    vi.spyOn(prisma.userBlock, 'findFirst').mockResolvedValue(null);
    vi.spyOn(prisma.friendship, 'findUnique').mockResolvedValue({ id: 'fr-1' } as any);
    vi.spyOn(prisma.notification, 'create').mockResolvedValue({ id: 'notif-1' } as any);
  });

  it('creates a valid skill exchange proposal and notifies recipient', async () => {
    (vi.spyOn(prisma.skill, 'findFirst') as any)
      .mockResolvedValueOnce(skillReact)
      .mockResolvedValueOnce(skillDsa);

    const created = {
      id: 'ex-1',
      proposerId: alice.id,
      recipientId: bob.id,
      offeredSkillId: skillReact.id,
      requestedSkillId: skillDsa.id,
      objectives: 'Learn trees & graphs while teaching React hooks',
      proposedStartTime: futureDate,
      durationMinutes: 60,
      notes: null,
      status: 'PENDING',
      counterStartTime: null,
      counterDurationMinutes: null,
      counterNotes: null,
      linkedSessionId: null,
      respondedById: null,
      respondedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      proposer: alice,
      recipient: bob,
      offeredSkill: skillReact,
      requestedSkill: skillDsa,
    };
    const createSpy = vi.spyOn(prisma.skillExchange, 'create').mockResolvedValue(created as any);
    const notifSpy = vi.spyOn(prisma.notification, 'create');

    const res = await request(app)
      .post('/api/skill-exchanges')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({
        recipientId: bob.id,
        offeredSkillName: 'React',
        requestedSkillName: 'Data Structures',
        objectives: 'Learn trees & graphs while teaching React hooks',
        proposedStartTime: futureDate.toISOString(),
        durationMinutes: 60,
      });

    expect(res.status).toBe(201);
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(notifSpy).toHaveBeenCalledTimes(1);
    expect(res.body.data.status).toBe('PENDING');
  });

  it('prevents self-exchange, missing skills, and blocked-user exchanges', async () => {
    const selfRes = await request(app)
      .post('/api/skill-exchanges')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({
        recipientId: alice.id,
        offeredSkillName: 'React',
        requestedSkillName: 'Data Structures',
        objectives: 'Self exchange attempt',
        proposedStartTime: futureDate.toISOString(),
        durationMinutes: 60,
      });
    expect(selfRes.status).toBe(400);

    vi.spyOn(prisma.skill, 'findFirst').mockResolvedValueOnce(null);
    const missingSkillRes = await request(app)
      .post('/api/skill-exchanges')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({
        recipientId: bob.id,
        offeredSkillName: 'NonExistentSkillXYZ',
        requestedSkillName: 'Data Structures',
        objectives: 'Learn DSA together',
        proposedStartTime: futureDate.toISOString(),
        durationMinutes: 60,
      });
    expect(missingSkillRes.status).toBe(400);

    vi.spyOn(prisma.userBlock, 'findFirst').mockResolvedValue({ id: 'blk-1' } as any);
    const blockedRes = await request(app)
      .post('/api/skill-exchanges')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({
        recipientId: bob.id,
        offeredSkillName: 'React',
        requestedSkillName: 'Data Structures',
        objectives: 'Blocked exchange attempt',
        proposedStartTime: futureDate.toISOString(),
        durationMinutes: 60,
      });
    expect(blockedRes.status).toBe(403);
  });

  it('enforces authorization, idempotent acceptance, and linked session creation', async () => {
    const baseEx = {
      id: 'ex-2',
      proposerId: alice.id,
      recipientId: bob.id,
      offeredSkillId: skillReact.id,
      requestedSkillId: skillDsa.id,
      objectives: 'Exchange React and DSA',
      proposedStartTime: futureDate,
      durationMinutes: 60,
      notes: null,
      status: 'PENDING',
      counterStartTime: null,
      counterDurationMinutes: null,
      counterNotes: null,
      linkedSessionId: null,
      respondedById: null,
      respondedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      proposer: alice,
      recipient: bob,
      offeredSkill: skillReact,
      requestedSkill: skillDsa,
    };

    vi.spyOn(prisma.skillExchange, 'findUnique').mockResolvedValue(baseEx as any);

    // Outsider cannot view
    const outsiderGet = await request(app)
      .get('/api/skill-exchanges/ex-2')
      .set('Authorization', `Bearer ${tokenCharlie}`);
    expect(outsiderGet.status).toBe(403);

    // Proposer cannot accept own pending exchange
    const selfAccept = await request(app)
      .post('/api/skill-exchanges/ex-2/accept')
      .set('Authorization', `Bearer ${tokenAlice}`);
    expect(selfAccept.status).toBe(403);

    // Recipient accepts -> creates linked LearningSession in transaction
    let sessionCreateCalls = 0;
    vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: any) => {
      const tx = {
        skillExchange: {
          findUnique: vi.fn().mockResolvedValue(baseEx),
          update: vi.fn().mockResolvedValue({
            ...baseEx,
            status: 'ACCEPTED',
            linkedSessionId: 'sess-linked-1',
            respondedById: bob.id,
          }),
        },
        learningSession: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockImplementation(async () => {
            sessionCreateCalls += 1;
            return { id: 'sess-linked-1' };
          }),
        },
      };
      return cb(tx);
    });

    const acceptRes = await request(app)
      .post('/api/skill-exchanges/ex-2/accept')
      .set('Authorization', `Bearer ${tokenBob}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.status).toBe('ACCEPTED');
    expect(acceptRes.body.data.linkedSessionId).toBe('sess-linked-1');
    expect(sessionCreateCalls).toBe(1);

    // Duplicate acceptance is idempotent and creates NO second session
    vi.spyOn(prisma.skillExchange, 'findUnique').mockResolvedValue({
      ...baseEx,
      status: 'ACCEPTED',
      linkedSessionId: 'sess-linked-1',
    } as any);
    const dupAccept = await request(app)
      .post('/api/skill-exchanges/ex-2/accept')
      .set('Authorization', `Bearer ${tokenBob}`);
    expect(dupAccept.status).toBe(200);
    expect(sessionCreateCalls).toBe(1);
  });

  it('supports counter-propose and rejects invalid transitions from DECLINED', async () => {
    const pendingEx = {
      id: 'ex-3',
      proposerId: alice.id,
      recipientId: bob.id,
      offeredSkillId: skillReact.id,
      requestedSkillId: skillDsa.id,
      objectives: 'Counter proposal test',
      proposedStartTime: futureDate,
      durationMinutes: 60,
      notes: null,
      status: 'PENDING',
      counterStartTime: null,
      counterDurationMinutes: null,
      counterNotes: null,
      linkedSessionId: null,
      respondedById: null,
      respondedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      proposer: alice,
      recipient: bob,
      offeredSkill: skillReact,
      requestedSkill: skillDsa,
    };
    vi.spyOn(prisma.skillExchange, 'findUnique').mockResolvedValueOnce(pendingEx as any);
    vi.spyOn(prisma.skillExchange, 'update').mockResolvedValueOnce({
      ...pendingEx,
      status: 'COUNTER_PROPOSED',
      counterStartTime: futureDate,
      counterDurationMinutes: 90,
      respondedById: bob.id,
    } as any);

    const counterRes = await request(app)
      .post('/api/skill-exchanges/ex-3/counter-propose')
      .set('Authorization', `Bearer ${tokenBob}`)
      .send({
        counterStartTime: futureDate.toISOString(),
        counterDurationMinutes: 90,
        counterNotes: '90 mins works better',
      });
    expect(counterRes.status).toBe(200);
    expect(counterRes.body.data.status).toBe('COUNTER_PROPOSED');

    // Declined exchange cannot be accepted
    vi.spyOn(prisma.skillExchange, 'findUnique').mockResolvedValueOnce({
      ...pendingEx,
      status: 'DECLINED',
    } as any);
    const acceptDeclined = await request(app)
      .post('/api/skill-exchanges/ex-3/accept')
      .set('Authorization', `Bearer ${tokenBob}`);
    expect(acceptDeclined.status).toBe(400);
  });
});
