import { prisma } from '../config/prisma.js';
import type { Prisma, StudyRoom, StudyRoomParticipant, WhiteboardDocument } from '@prisma/client';
import { AppError } from '../middleware/errorHandler.js';
import { HTTP_STATUS, type StudyRoomRole } from '@skillswap/shared';

export type StudyRoomAction =
  | 'VIEW_ROOM'
  | 'VIEW_BOARD'
  | 'READ_REVISIONS'
  | 'JOIN_SOCKET'
  | 'BROADCAST_CURSOR'
  | 'SIGNAL'
  | 'EDIT_BOARD'
  | 'CLEAR_BOARD'
  | 'SAVE_BOARD'
  | 'RESTORE_REVISION'
  | 'UPDATE_ROOM'
  | 'MANAGE_PARTICIPANTS'
  | 'END_ROOM';

const ACTION_ALLOWED_ROLES: Record<StudyRoomAction, readonly StudyRoomRole[]> = {
  VIEW_ROOM: ['OWNER', 'EDITOR', 'VIEWER'],
  VIEW_BOARD: ['OWNER', 'EDITOR', 'VIEWER'],
  READ_REVISIONS: ['OWNER', 'EDITOR', 'VIEWER'],
  JOIN_SOCKET: ['OWNER', 'EDITOR', 'VIEWER'],
  BROADCAST_CURSOR: ['OWNER', 'EDITOR', 'VIEWER'],
  SIGNAL: ['OWNER', 'EDITOR', 'VIEWER'],
  EDIT_BOARD: ['OWNER', 'EDITOR'],
  CLEAR_BOARD: ['OWNER', 'EDITOR'],
  SAVE_BOARD: ['OWNER', 'EDITOR'],
  RESTORE_REVISION: ['OWNER', 'EDITOR'],
  UPDATE_ROOM: ['OWNER'],
  MANAGE_PARTICIPANTS: ['OWNER'],
  END_ROOM: ['OWNER'],
};

const ACTIVE_REQUIRED_ACTIONS = new Set<StudyRoomAction>([
  'JOIN_SOCKET',
  'BROADCAST_CURSOR',
  'SIGNAL',
  'EDIT_BOARD',
  'CLEAR_BOARD',
  'SAVE_BOARD',
  'RESTORE_REVISION',
  'UPDATE_ROOM',
  'MANAGE_PARTICIPANTS',
]);

export interface StudyRoomUserSummary {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
}

export interface StudyRoomParticipantRecord extends StudyRoomParticipant {
  user?: StudyRoomUserSummary;
}

export interface StudyRoomWhiteboardRecord extends Omit<WhiteboardDocument, 'elements'> {
  elements: Prisma.JsonValue;
}

export interface StudyRoomRecord extends StudyRoom {
  creator?: StudyRoomUserSummary;
  session?: {
    id: string;
    title: string;
    topic: string;
    startTime: Date;
    endTime: Date;
  } | null;
  participants: StudyRoomParticipantRecord[];
  whiteboards?: StudyRoomWhiteboardRecord[];
}

export interface StudyRoomAuthorizationResult {
  room: StudyRoomRecord;
  role: StudyRoomRole;
  isOwner: boolean;
  participant: StudyRoomParticipantRecord | null;
}

export async function isBlockedBetween(userAId: string, userBId: string): Promise<boolean> {
  if (!userAId || !userBId || userAId === userBId) return false;
  const block = await prisma.userBlock.findFirst({
    where: {
      OR: [
        { blockerId: userAId, blockedId: userBId },
        { blockerId: userBId, blockedId: userAId },
      ],
    },
  });
  return Boolean(block);
}

function getDeniedRoleMessage(action: StudyRoomAction): string {
  switch (action) {
    case 'EDIT_BOARD':
      return 'Unauthorized: Viewers cannot modify the whiteboard';
    case 'CLEAR_BOARD':
      return 'Unauthorized: Viewers cannot clear the whiteboard';
    case 'SAVE_BOARD':
      return 'Unauthorized: Viewers cannot save whiteboard';
    case 'RESTORE_REVISION':
      return 'Unauthorized: Viewers cannot restore revisions';
    case 'UPDATE_ROOM':
      return 'Unauthorized: Only room owners can update room settings';
    case 'MANAGE_PARTICIPANTS':
      return 'Unauthorized: Only room owners can manage collaborators';
    case 'END_ROOM':
      return 'Unauthorized: Only room owners can end the study room';
    default:
      return 'Unauthorized: Insufficient study room permissions';
  }
}

export async function authorizeStudyRoomAccess(
  userId: string,
  roomId: string,
  action: StudyRoomAction,
  options?: {
    requireVerifiedEmail?: boolean;
    requireActive?: boolean;
    includeDetails?: boolean;
    boardId?: string;
  }
): Promise<StudyRoomAuthorizationResult> {
  if (!userId || !roomId) {
    throw new AppError('Unauthorized: Missing authentication or room context', HTTP_STATUS.UNAUTHORIZED);
  }

  if (options?.requireVerifiedEmail) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isEmailVerified: true },
    });
    if (!user) {
      throw new AppError('Unauthorized: User account no longer exists', HTTP_STATUS.UNAUTHORIZED);
    }
    if (!user.isEmailVerified) {
      throw new AppError('Verify your email to continue.', HTTP_STATUS.FORBIDDEN);
    }
  }

  const room = await prisma.studyRoom.findUnique({
    where: { id: roomId },
    include: options?.includeDetails
      ? {
          creator: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
          session: { select: { id: true, title: true, topic: true, startTime: true, endTime: true } },
          participants: {
            include: {
              user: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
            },
          },
          whiteboards: true,
        }
      : {
          participants: true,
        },
  });

  if (!room) {
    throw new AppError('Study room not found', HTTP_STATUS.NOT_FOUND);
  }

  const blockedWithCreator = await isBlockedBetween(userId, room.creatorId);
  if (blockedWithCreator) {
    throw new AppError('Access to this study room is blocked', HTTP_STATUS.FORBIDDEN);
  }

  const requireActive = options?.requireActive ?? ACTIVE_REQUIRED_ACTIONS.has(action);
  if (requireActive && !room.isActive) {
    throw new AppError('This study room is no longer available.', HTTP_STATUS.BAD_REQUEST);
  }

  const participant = (room.participants || []).find((p) => p.userId === userId) || null;
  const isCreator = room.creatorId === userId;

  let role: StudyRoomRole | null = null;
  let isOwner = false;

  if (isCreator) {
    role = 'OWNER';
    isOwner = true;
  } else if (participant) {
    if (participant.leftAt) {
      throw new AppError(
        'Unauthorized: You are no longer an active participant in this study room',
        HTTP_STATUS.FORBIDDEN
      );
    }
    if (participant.role === 'OWNER' || participant.role === 'EDITOR' || participant.role === 'VIEWER') {
      role = participant.role;
      isOwner = participant.role === 'OWNER';
    }
  } else if (room.sessionId && action === 'VIEW_ROOM') {
    const sessionPart = await prisma.sessionParticipant.findFirst({
      where: { sessionId: room.sessionId, userId, status: 'ACCEPTED' },
    });
    if (sessionPart) {
      // Read-only view access before explicitly joining as a room participant
      role = 'VIEWER';
    }
  }

  if (!role) {
    throw new AppError(
      'Unauthorized: You are not a participant in this study room',
      HTTP_STATUS.FORBIDDEN
    );
  }

  const allowedRoles = ACTION_ALLOWED_ROLES[action];
  if (!allowedRoles.includes(role)) {
    throw new AppError(getDeniedRoleMessage(action), HTTP_STATUS.FORBIDDEN);
  }

  if (options?.boardId) {
    const board = await prisma.whiteboardDocument.findFirst({
      where: { id: options.boardId, roomId },
    });
    if (!board) {
      throw new AppError('Whiteboard not found in this study room', HTTP_STATUS.NOT_FOUND);
    }
  }

  return {
    room,
    role,
    isOwner,
    participant,
  };
}
