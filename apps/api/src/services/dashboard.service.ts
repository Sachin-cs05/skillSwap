import { prisma } from '../config/prisma.js';
import type {
  DashboardSummaryDto,
  ActivityItemDto,
  DashboardRecentConversationDto,
  MessageType,
} from '@skillswap/shared';
import { formatLearningSessionDto } from './session.service.js';
import { formatLearningResourceDto } from './resource.service.js';
import { isUserOnline } from '../socket/index.js';

export async function getDashboardSummary(userId: string): Promise<DashboardSummaryDto> {
  const now = new Date();

  const blocks = await prisma.userBlock.findMany({
    where: {
      OR: [{ blockerId: userId }, { blockedId: userId }],
    },
    select: { blockerId: true, blockedId: true },
  });

  const blockedUserIds = Array.from(
    new Set(blocks.map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId)))
  );
  const notBlockedOrganizer =
    blockedUserIds.length > 0 ? { organizerId: { notIn: blockedUserIds } } : {};
  const notBlockedCreator =
    blockedUserIds.length > 0 ? { creatorId: { notIn: blockedUserIds } } : {};

  const [
    userWithCounts,
    upcomingSessionsRaw,
    pendingInvitationsRaw,
    completedSessionsRaw,
    recentResourcesRaw,
    sharedResourcesCount,
    pendingConnectionRequestsCount,
    outgoingConnectionRequestsCount,
    friendshipsRaw,
    activeCodeWorkspacesCount,
    activeStudyRoomsCount,
    conversationsRaw,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: {
          include: {
            _count: {
              select: {
                teachingSkills: true,
                learningGoals: true,
              },
            },
          },
        },
      },
    }),

    // Upcoming sessions organized by user or where user is ACCEPTED participant
    prisma.learningSession.findMany({
      where: {
        endTime: { gte: now },
        status: { in: ['ACCEPTED', 'PENDING'] },
        ...notBlockedOrganizer,
        OR: [
          { organizerId: userId },
          {
            participants: {
              some: {
                userId,
                status: 'ACCEPTED',
              },
            },
          },
        ],
      },
      take: 10,
      orderBy: { startTime: 'asc' },
      include: {
        organizer: { select: { id: true, fullName: true, avatarUrl: true } },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                avatarUrl: true,
                profile: { select: { college: true } },
              },
            },
          },
        },
      },
    }),

    // Pending session invitations where user is an invitee
    prisma.learningSession.findMany({
      where: {
        endTime: { gte: now },
        status: 'PENDING',
        ...notBlockedOrganizer,
        participants: {
          some: {
            userId,
            role: 'INVITEE',
            status: 'PENDING',
          },
        },
      },
      take: 5,
      orderBy: { startTime: 'asc' },
      include: {
        organizer: { select: { id: true, fullName: true, avatarUrl: true } },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                avatarUrl: true,
                profile: { select: { college: true } },
              },
            },
          },
        },
      },
    }),

    // Completed sessions (exclude cancelled/declined/incomplete)
    prisma.learningSession.findMany({
      where: {
        status: 'COMPLETED',
        ...notBlockedOrganizer,
        OR: [
          { organizerId: userId },
          { participants: { some: { userId, status: 'ACCEPTED' } } },
        ],
      },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        startTime: true,
        endTime: true,
        title: true,
        updatedAt: true,
      },
    }),

    // Recent resources shared with or created by user (excluding private items from other users)
    prisma.learningResource.findMany({
      where: {
        OR: [
          { creatorId: userId },
          {
            isPrivate: false,
            ...notBlockedCreator,
            OR: [
              { targetUserId: userId },
              {
                session: {
                  OR: [
                    { organizerId: userId },
                    { participants: { some: { userId, status: 'ACCEPTED' } } },
                  ],
                },
              },
            ],
          },
        ],
      },
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: {
        creator: { select: { id: true, fullName: true, avatarUrl: true } },
        session: { select: { id: true, title: true } },
      },
    }),

    // Total accessible resources count
    prisma.learningResource.count({
      where: {
        OR: [
          { creatorId: userId },
          {
            isPrivate: false,
            ...notBlockedCreator,
            targetUserId: userId,
          },
        ],
      },
    }),

    // Genuine pending incoming connection requests (excluding blocked senders)
    prisma.friendRequest.count({
      where: {
        receiverId: userId,
        status: 'PENDING',
        ...(blockedUserIds.length > 0 ? { senderId: { notIn: blockedUserIds } } : {}),
      },
    }),

    // Genuine pending outgoing connection requests
    prisma.friendRequest.count({
      where: {
        senderId: userId,
        status: 'PENDING',
        ...(blockedUserIds.length > 0 ? { receiverId: { notIn: blockedUserIds } } : {}),
      },
    }),

    // Accepted peer connections
    prisma.friendship.findMany({
      where: {
        OR: [{ user1Id: userId }, { user2Id: userId }],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        user1: { select: { id: true, fullName: true } },
        user2: { select: { id: true, fullName: true } },
      },
    }),

    // Accessible code workspaces count
    prisma.codeWorkspace.count({
      where: {
        ...notBlockedCreator,
        OR: [{ creatorId: userId }, { participants: { some: { userId } } }],
      },
    }),

    // Accessible active study rooms count
    prisma.studyRoom.count({
      where: {
        isActive: true,
        ...notBlockedCreator,
        OR: [
          { creatorId: userId },
          { participants: { some: { userId, leftAt: null } } },
        ],
      },
    }),

    // Recent conversations involving user
    prisma.conversation.findMany({
      where: {
        OR: [{ user1Id: userId }, { user2Id: userId }],
      },
      take: 10,
      orderBy: [{ lastMessageAt: 'desc' }, { updatedAt: 'desc' }],
      include: {
        user1: { select: { id: true, fullName: true, avatarUrl: true } },
        user2: { select: { id: true, fullName: true, avatarUrl: true } },
        messages: {
          take: 1,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            senderId: true,
            type: true,
            content: true,
            createdAt: true,
          },
        },
      },
    }),
  ]);

  // Filter friendships and calculate non-blocked connection count
  const blockedSet = new Set(blockedUserIds);
  const nonBlockedFriendships = friendshipsRaw.filter((f) => {
    const otherId = f.user1Id === userId ? f.user2Id : f.user1Id;
    return !blockedSet.has(otherId);
  });

  // Filter recent conversations (exclude blocked participants) and batch unread count lookup
  const eligibleConversations = conversationsRaw
    .filter((conv) => {
      const otherUserId = conv.user1Id === userId ? conv.user2Id : conv.user1Id;
      return !blockedSet.has(otherUserId);
    })
    .slice(0, 4);

  const unreadByConv = new Map<string, number>();
  if (eligibleConversations.length > 0) {
    const unreadMessages = await prisma.message.findMany({
      where: {
        conversationId: { in: eligibleConversations.map((c) => c.id) },
        senderId: { not: userId },
        isRead: false,
      },
      select: { conversationId: true },
    });
    for (const msg of unreadMessages) {
      unreadByConv.set(msg.conversationId, (unreadByConv.get(msg.conversationId) || 0) + 1);
    }
  }

  const recentConversations: DashboardRecentConversationDto[] = eligibleConversations.map((conv) => {
    const otherUser = conv.user1Id === userId ? conv.user2 : conv.user1;
    const latestMsg = conv.messages[0];
    return {
      id: conv.id,
      participant: {
        id: otherUser.id,
        fullName: otherUser.fullName,
        avatarUrl: otherUser.avatarUrl || null,
        isOnline: isUserOnline(otherUser.id),
      },
      lastMessage: latestMsg
        ? {
            id: latestMsg.id,
            senderId: latestMsg.senderId,
            type: latestMsg.type as MessageType,
            content: latestMsg.content,
            createdAt: latestMsg.createdAt.toISOString(),
          }
        : null,
      unreadCount: unreadByConv.get(conv.id) || 0,
      updatedAt: (conv.lastMessageAt || conv.updatedAt).toISOString(),
    };
  });

  // Calculate total scheduled study hours strictly from completed sessions
  let totalStudyMinutes = 0;
  for (const session of completedSessionsRaw) {
    const duration = (session.endTime.getTime() - session.startTime.getTime()) / (1000 * 60);
    if (duration > 0) {
      totalStudyMinutes += duration;
    }
  }
  const totalStudyHours = Math.round((totalStudyMinutes / 60) * 10) / 10;

  // Build real recent activity feed (only verifiable records)
  const recentActivity: ActivityItemDto[] = [];

  for (const s of completedSessionsRaw.slice(0, 3)) {
    recentActivity.push({
      id: `act-sess-done-${s.id}`,
      type: 'SESSION',
      title: `Completed study session "${s.title}"`,
      description: 'Peer learning session marked completed.',
      timestamp: s.updatedAt.toISOString(),
    });
  }

  for (const s of upcomingSessionsRaw.slice(0, 2)) {
    if (s.createdAt) {
      recentActivity.push({
        id: `act-sess-sched-${s.id}`,
        type: 'SESSION',
        title: `Upcoming session "${s.title}"`,
        description: `Scheduled for ${s.startTime.toISOString().slice(0, 10)}`,
        timestamp: s.createdAt.toISOString(),
      });
    }
  }

  for (const r of recentResourcesRaw.slice(0, 3)) {
    recentActivity.push({
      id: `act-res-${r.id}`,
      type: 'RESOURCE',
      title: `Added ${r.type.toLowerCase()}: "${r.title}"`,
      description: r.session ? `Shared in session "${r.session.title}"` : 'Study workspace resource',
      timestamp: r.createdAt.toISOString(),
    });
  }

  for (const f of nonBlockedFriendships.slice(0, 2)) {
    const partner = f.user1Id === userId ? f.user2 : f.user1;
    recentActivity.push({
      id: `act-conn-${f.id}`,
      type: 'CONNECTION',
      title: `Connected with ${partner.fullName}`,
      description: 'Study partner connection accepted.',
      timestamp: f.createdAt.toISOString(),
    });
  }

  recentActivity.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const activeWorkspacesCount = activeCodeWorkspacesCount + activeStudyRoomsCount;

  return {
    upcomingSessionsCount: upcomingSessionsRaw.length,
    pendingInvitationsCount: pendingInvitationsRaw.length,
    pendingConnectionRequestsCount,
    outgoingConnectionRequestsCount,
    connectionsCount: nonBlockedFriendships.length,
    completedSessionsCount: completedSessionsRaw.length,
    totalStudyHours,
    learningGoalsCount: userWithCounts?.profile?._count.learningGoals || 0,
    teachingSkillsCount: userWithCounts?.profile?._count.teachingSkills || 0,
    sharedResourcesCount,
    activeCodeWorkspacesCount,
    activeStudyRoomsCount,
    activeWorkspacesCount,
    recentActivity: recentActivity.slice(0, 6),
    upcomingSessions: upcomingSessionsRaw.slice(0, 5).map(formatLearningSessionDto),
    pendingInvitations: pendingInvitationsRaw.map(formatLearningSessionDto),
    recentResources: recentResourcesRaw.map(formatLearningResourceDto),
    recentConversations,
  };
}
