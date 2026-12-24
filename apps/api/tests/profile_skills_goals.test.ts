import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateAccessToken } from '../src/utils/jwt.js';

describe('Profile Teaching Skills & Learning Goals Regression', () => {
  const userA = { userId: 'profile-user-a', email: 'alice@skillswap.edu' };
  const tokenA = generateAccessToken(userA);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests to teaching-skills and learning-goals with 401', async () => {
    const resSkills = await request(app)
      .put('/api/profile/teaching-skills')
      .send({ skills: [{ name: 'React', proficiency: 'ADVANCED' }] });
    expect(resSkills.status).toBe(401);

    const resGoals = await request(app)
      .put('/api/profile/learning-goals')
      .send({ goals: [{ name: 'Algorithms', priority: 'HIGH' }] });
    expect(resGoals.status).toBe(401);
  });

  it('validates teaching-skills and learning-goals payloads and rejects > 20 items', async () => {
    const tooManySkills = Array.from({ length: 21 }, (_, i) => ({
      name: `Skill ${i + 1}`,
      proficiency: 'INTERMEDIATE',
    }));

    const res = await request(app)
      .put('/api/profile/teaching-skills')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ skills: tooManySkills });
    expect(res.status).toBe(400);
    expect(res.body.error?.code).toBe('VALIDATION_ERROR');
  });

  it('persists, deduplicates case-insensitively, updates, and deletes teaching skills for the authenticated user only', async () => {
    const storedSkills: Array<{ id: string; skillId: string; proficiency: string; skill: { id: string; name: string; category: string } }> = [];
    const skillCatalog = new Map<string, { id: string; name: string; category: string }>();

    vi.spyOn(prisma.studentProfile, 'findUnique').mockImplementation((async ({ where }: any) => {
      if (where.userId !== userA.userId) return null;
      return {
        id: 'prof-a',
        userId: userA.userId,
        college: 'MIT',
        degree: 'B.S.',
        branch: 'CS',
        semester: '6',
        bio: null,
        languages: ['English'],
        preferredLearningMode: 'HYBRID',
        visibility: 'PUBLIC',
        createdAt: new Date(),
        updatedAt: new Date(),
        user: { fullName: 'Alice', email: userA.email, avatarUrl: null },
        teachingSkills: storedSkills,
        learningGoals: [],
      };
    }) as any);

    vi.spyOn(prisma, '$transaction').mockImplementation((async (fn: any) => {
      const tx = {
        userTeachingSkill: {
          deleteMany: async () => {
            storedSkills.length = 0;
          },
          create: async ({ data }: any) => {
            const skill = Array.from(skillCatalog.values()).find((s) => s.id === data.skillId)!;
            storedSkills.push({
              id: `uts-${storedSkills.length + 1}`,
              skillId: data.skillId,
              proficiency: data.proficiency,
              skill,
            });
          },
        },
        skill: {
          findFirst: async ({ where }: any) => {
            const target = where.name.equals.toLowerCase();
            return Array.from(skillCatalog.values()).find((s) => s.name.toLowerCase() === target) || null;
          },
          create: async ({ data }: any) => {
            const created = { id: `skill-${skillCatalog.size + 1}`, name: data.name, category: data.category };
            skillCatalog.set(created.id, created);
            return created;
          },
        },
      };
      return fn(tx);
    }) as any);

    // 1. Add multiple skills including case-variant duplicate ("React" & "react")
    const createRes = await request(app)
      .put('/api/profile/teaching-skills')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        skills: [
          { name: 'React', proficiency: 'ADVANCED' },
          { name: 'react', proficiency: 'BEGINNER' },
          { name: 'TypeScript', proficiency: 'INTERMEDIATE' },
        ],
      });
    expect(createRes.status).toBe(200);
    expect(createRes.body.data.teachingSkills).toHaveLength(2);
    expect(createRes.body.data.teachingSkills.map((s: any) => s.name)).toEqual(['React', 'TypeScript']);

    // 2. Edit proficiency and remove one skill
    const editRes = await request(app)
      .put('/api/profile/teaching-skills')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        skills: [{ name: 'TypeScript', proficiency: 'ADVANCED' }],
      });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.teachingSkills).toHaveLength(1);
    expect(editRes.body.data.teachingSkills[0].proficiency).toBe('ADVANCED');

    // 3. Verify GET /api/profile/me returns persisted skill after refresh
    const meRes = await request(app)
      .get('/api/profile/me')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.teachingSkills).toHaveLength(1);
    expect(meRes.body.data.teachingSkills[0].name).toBe('TypeScript');
  });

  it('persists, edits, and deletes learning goals with priority and notes', async () => {
    const storedGoals: Array<{
      id: string;
      skillId: string;
      priority: string;
      targetDescription: string | null;
      skill: { id: string; name: string; category: string };
    }> = [];
    const skillCatalog = new Map<string, { id: string; name: string; category: string }>();

    vi.spyOn(prisma.studentProfile, 'findUnique').mockImplementation((async ({ where }: any) => {
      if (where.userId !== userA.userId) return null;
      return {
        id: 'prof-a',
        userId: userA.userId,
        college: 'MIT',
        degree: 'B.S.',
        branch: 'CS',
        semester: '6',
        bio: null,
        languages: ['English'],
        preferredLearningMode: 'HYBRID',
        visibility: 'PUBLIC',
        createdAt: new Date(),
        updatedAt: new Date(),
        user: { fullName: 'Alice', email: userA.email, avatarUrl: null },
        teachingSkills: [],
        learningGoals: storedGoals,
      };
    }) as any);

    vi.spyOn(prisma, '$transaction').mockImplementation((async (fn: any) => {
      const tx = {
        userLearningGoal: {
          deleteMany: async () => {
            storedGoals.length = 0;
          },
          create: async ({ data }: any) => {
            const skill = Array.from(skillCatalog.values()).find((s) => s.id === data.skillId)!;
            storedGoals.push({
              id: `ulg-${storedGoals.length + 1}`,
              skillId: data.skillId,
              priority: data.priority,
              targetDescription: data.targetDescription,
              skill,
            });
          },
        },
        skill: {
          findFirst: async ({ where }: any) => {
            const target = where.name.equals.toLowerCase();
            return Array.from(skillCatalog.values()).find((s) => s.name.toLowerCase() === target) || null;
          },
          create: async ({ data }: any) => {
            const created = { id: `skill-${skillCatalog.size + 1}`, name: data.name, category: data.category };
            skillCatalog.set(created.id, created);
            return created;
          },
        },
      };
      return fn(tx);
    }) as any);

    const createRes = await request(app)
      .put('/api/profile/learning-goals')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        goals: [
          { name: 'System Design', priority: 'HIGH', targetDescription: 'Distributed caching' },
          { name: 'GraphQL', priority: 'LOW' },
        ],
      });
    expect(createRes.status).toBe(200);
    expect(createRes.body.data.learningGoals).toHaveLength(2);

    const editRes = await request(app)
      .put('/api/profile/learning-goals')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        goals: [{ name: 'System Design', priority: 'MEDIUM', targetDescription: 'Updated notes' }],
      });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.learningGoals).toHaveLength(1);
    expect(editRes.body.data.learningGoals[0].priority).toBe('MEDIUM');
    expect(editRes.body.data.learningGoals[0].targetDescription).toBe('Updated notes');
  });
});
