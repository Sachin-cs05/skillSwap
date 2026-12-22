import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateAccessToken } from '../src/utils/jwt.js';

describe('Phase 3 Tasks 3.1 & 3.2: Real Dashboard Metrics, Activity & Data Isolation', () => {
  const newStudent = {
    id: 'dash-new-user',
    email: 'new.student@example.com',
    fullName: 'New Student',
    isEmailVerified: true,
    avatarUrl: null,
  };

  const activeStudent = {
    id: 'dash-active-user',
    email: 'active.student@example.com',
    fullName: 'Active Student',
    isEmailVerified: true,
    avatarUrl: null,
  };

  const partnerUser = {
    id: 'dash-partner-user',
    email: 'partner@example.com',
    fullName: 'Jordan Partner',
    isEmailVerified: true,
    avatarUrl: null,
  };

  const blockedUser = {
    id: 'dash-blocked-user',
    email: 'blocked@example.com',
    fullName: 'Blocked User',
    isEmailVerified: true,
    avatarUrl: null,
  };

  const newToken = generateAccessToken({ userId: newStudent.id, email: newStudent.email });
  const activeToken = generateAccessToken({ userId: activeStudent.id, email: activeStudent.email });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('Scenario 1: returns valid zeros and empty lists for a newly registered student', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      ...newStudent,
      profile: { _count: { teachingSkills: 0, learningGoals: 0 } },
    } as any);
    vi.spyOn(prisma.userBlock, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.learningSession, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.learningResource, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.learningResource, 'count').mockResolvedValue(0);
    vi.spyOn(prisma.friendRequest, 'count').mockResolvedValue(0);
    vi.spyOn(prisma.friendship, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.codeWorkspace, 'count').mockResolvedValue(0);
    vi.spyOn(prisma.studyRoom, 'count').mockResolvedValue(0);
    vi.spyOn(prisma.conversation, 'findMany').mockResolvedValue([]);

    const res = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${newToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      totalStudyHours: 0,
      completedSessionsCount: 0,
      upcomingSessionsCount: 0,
      pendingInvitationsCount: 0,
      pendingConnectionRequestsCount: 0,
      outgoingConnectionRequestsCount: 0,
      connectionsCount: 0,
      activeCodeWorkspacesCount: 0,
      activeStudyRoomsCount: 0,
      activeWorkspacesCount: 0,
      sharedResourcesCount: 0,
      recentActivity: [],
      upcomingSessions: [],
      pendingInvitations: [],
      recentResources: [],
      recentConversations: [],
    });
  });

  it('Scenario 2: computes genuine completed hours, requests, workspaces, conversations, and blocked exclusions', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      ...activeStudent,
      profile: { _count: { teachingSkills: 2, learningGoals: 3 } },
    } as any);

    // blockedUser is blocked by activeStudent
    const blockSpy = vi.spyOn(prisma.userBlock, 'findMany').mockResolvedValue([
      { blockerId: activeStudent.id, blockedId: blockedUser.id } as any,
    ]);

    const futureStart = new Date(Date.now() + 3600_000);
    const futureEnd = new Date(Date.now() + 7200_000);

    const sessionFindManySpy = (
      vi.spyOn(prisma.learningSession, 'findMany') as any
    ).mockImplementation(async (args: any) => {
        if (args.where?.status?.in) {
          // Verify blocked organizer excluded in query filter
          expect(args.where.organizerId?.notIn).toContain(blockedUser.id);
          return [
            {
              id: 'sess-up-real',
              organizerId: activeStudent.id,
              title: 'Graph Algorithms Prep',
              topic: 'BFS / DFS',
              startTime: futureStart,
              endTime: futureEnd,
              timeZone: 'UTC',
              mode: 'ONLINE',
              status: 'ACCEPTED',
              createdAt: new Date(),
              updatedAt: new Date(),
              organizer: activeStudent,
              participants: [],
            },
          ] as any;
        }
        if (args.where?.status === 'PENDING') {
          return [];
        }
        if (args.where?.status === 'COMPLETED') {
          // 90 mins + 45 mins = 135 mins = 2.25 -> 2.3 hours
          return [
            {
              id: 'sess-c1',
              title: 'SQL Indexing Deep Dive',
              startTime: new Date('2026-10-01T10:00:00Z'),
              endTime: new Date('2026-10-01T11:30:00Z'),
              updatedAt: new Date('2026-10-01T11:30:00Z'),
            },
            {
              id: 'sess-c2',
              title: 'HTTP Caching Review',
              startTime: new Date('2026-10-02T14:00:00Z'),
              endTime: new Date('2026-10-02T14:45:00Z'),
              updatedAt: new Date('2026-10-02T14:45:00Z'),
            },
          ] as any;
        }
        return [];
      });

    vi.spyOn(prisma.learningResource, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.learningResource, 'count').mockResolvedValue(2);

    // Incoming = 2, Outgoing = 1 (queries distinguish receiverId vs senderId)
    (vi.spyOn(prisma.friendRequest, 'count') as any).mockImplementation(async (args: any) => {
      if (args.where?.receiverId === activeStudent.id) return 2;
      if (args.where?.senderId === activeStudent.id) return 1;
      return 0;
    });

    // Two friendships in DB, one with blockedUser which must be filtered out
    vi.spyOn(prisma.friendship, 'findMany').mockResolvedValue([
      {
        id: 'fr-1',
        user1Id: activeStudent.id,
        user2Id: partnerUser.id,
        createdAt: new Date('2026-10-03T10:00:00Z'),
        user1: activeStudent,
        user2: partnerUser,
      },
      {
        id: 'fr-blocked',
        user1Id: activeStudent.id,
        user2Id: blockedUser.id,
        createdAt: new Date('2026-10-03T09:00:00Z'),
        user1: activeStudent,
        user2: blockedUser,
      },
    ] as any);

    vi.spyOn(prisma.codeWorkspace, 'count').mockResolvedValue(3);
    vi.spyOn(prisma.studyRoom, 'count').mockResolvedValue(1);

    // Two conversations in DB: one with partnerUser, one with blockedUser (must be excluded)
    vi.spyOn(prisma.conversation, 'findMany').mockResolvedValue([
      {
        id: 'conv-partner',
        user1Id: activeStudent.id,
        user2Id: partnerUser.id,
        lastMessageAt: new Date('2026-10-03T12:00:00Z'),
        updatedAt: new Date('2026-10-03T12:00:00Z'),
        user1: activeStudent,
        user2: partnerUser,
        messages: [
          {
            id: 'msg-1',
            senderId: partnerUser.id,
            type: 'TEXT',
            content: 'See you at our study session!',
            createdAt: new Date('2026-10-03T12:00:00Z'),
          },
        ],
      },
      {
        id: 'conv-blocked',
        user1Id: activeStudent.id,
        user2Id: blockedUser.id,
        lastMessageAt: new Date('2026-10-03T12:05:00Z'),
        updatedAt: new Date('2026-10-03T12:05:00Z'),
        user1: activeStudent,
        user2: blockedUser,
        messages: [
          {
            id: 'msg-blk',
            senderId: blockedUser.id,
            type: 'TEXT',
            content: 'Should not appear',
            createdAt: new Date('2026-10-03T12:05:00Z'),
          },
        ],
      },
    ] as any);

    // 2 unread messages in conv-partner
    vi.spyOn(prisma.message, 'findMany').mockResolvedValue([
      { conversationId: 'conv-partner' },
      { conversationId: 'conv-partner' },
    ] as any);

    const res = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${activeToken}`);

    expect(blockSpy).toHaveBeenCalled();
    expect(sessionFindManySpy).toHaveBeenCalled();
    expect(res.status).toBe(200);
    expect(res.body.data.totalStudyHours).toBe(2.3);
    expect(res.body.data.completedSessionsCount).toBe(2);
    expect(res.body.data.upcomingSessionsCount).toBe(1);
    expect(res.body.data.pendingConnectionRequestsCount).toBe(2);
    expect(res.body.data.outgoingConnectionRequestsCount).toBe(1);
    expect(res.body.data.connectionsCount).toBe(1);
    expect(res.body.data.activeCodeWorkspacesCount).toBe(3);
    expect(res.body.data.activeStudyRoomsCount).toBe(1);
    expect(res.body.data.activeWorkspacesCount).toBe(4);
    expect(res.body.data.recentConversations).toHaveLength(1);
    expect(res.body.data.recentConversations[0]).toMatchObject({
      id: 'conv-partner',
      unreadCount: 2,
      participant: { id: partnerUser.id, fullName: partnerUser.fullName },
      lastMessage: { content: 'See you at our study session!' },
    });
    expect(res.body.data.recentActivity.some((a: any) => a.type === 'CONNECTION' && a.title.includes('Jordan Partner'))).toBe(true);
    expect(res.body.data.recentActivity.some((a: any) => a.title.includes('Blocked User'))).toBe(false);
  });

  it('Scenario 3: propagates API failures with 500 instead of returning fake fallback data', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(newStudent as any);
    vi.spyOn(prisma.userBlock, 'findMany').mockRejectedValue(new Error('Database connection lost'));

    const res = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${newToken}`);

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
  });
});
