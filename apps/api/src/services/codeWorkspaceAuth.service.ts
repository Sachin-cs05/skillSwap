import { prisma } from '../config/prisma.js';
import type { CodeDocument, CodeWorkspace, CodeWorkspaceParticipant } from '@prisma/client';
import { AppError } from '../middleware/errorHandler.js';
import { HTTP_STATUS, type WorkspaceRole } from '@skillswap/shared';
import { isBlockedBetween } from './studyRoomAuth.service.js';

export type CodeWorkspaceAction =
  | 'VIEW_WORKSPACE'
  | 'LOAD_DOCUMENT'
  | 'LIST_REVISIONS'
  | 'JOIN_SOCKET'
  | 'AWARENESS_UPDATE'
  | 'CREATE_DOCUMENT'
  | 'UPDATE_DOCUMENT'
  | 'DELETE_DOCUMENT'
  | 'EDIT_DOCUMENT'
  | 'SAVE_DOCUMENT'
  | 'RESTORE_REVISION'
  | 'UPDATE_WORKSPACE'
  | 'DELETE_WORKSPACE'
  | 'MANAGE_PARTICIPANTS';

const ACTION_ALLOWED_ROLES: Record<CodeWorkspaceAction, readonly WorkspaceRole[]> = {
  VIEW_WORKSPACE: ['OWNER', 'EDITOR', 'VIEWER'],
  LOAD_DOCUMENT: ['OWNER', 'EDITOR', 'VIEWER'],
  LIST_REVISIONS: ['OWNER', 'EDITOR', 'VIEWER'],
  JOIN_SOCKET: ['OWNER', 'EDITOR', 'VIEWER'],
  AWARENESS_UPDATE: ['OWNER', 'EDITOR', 'VIEWER'],
  CREATE_DOCUMENT: ['OWNER', 'EDITOR'],
  UPDATE_DOCUMENT: ['OWNER', 'EDITOR'],
  DELETE_DOCUMENT: ['OWNER', 'EDITOR'],
  EDIT_DOCUMENT: ['OWNER', 'EDITOR'],
  SAVE_DOCUMENT: ['OWNER', 'EDITOR'],
  RESTORE_REVISION: ['OWNER', 'EDITOR'],
  UPDATE_WORKSPACE: ['OWNER'],
  DELETE_WORKSPACE: ['OWNER'],
  MANAGE_PARTICIPANTS: ['OWNER'],
};

function getDeniedRoleMessage(action: CodeWorkspaceAction): string {
  switch (action) {
    case 'CREATE_DOCUMENT':
      return 'Unauthorized: Viewers cannot create new documents';
    case 'UPDATE_DOCUMENT':
      return 'Unauthorized: Viewers cannot edit document properties';
    case 'DELETE_DOCUMENT':
      return 'Unauthorized: Viewers cannot delete documents';
    case 'EDIT_DOCUMENT':
      return 'Unauthorized: Viewers cannot make edits to the code';
    case 'SAVE_DOCUMENT':
      return 'Unauthorized: Viewers cannot save code';
    case 'RESTORE_REVISION':
      return 'Unauthorized: Viewers cannot restore revisions';
    case 'UPDATE_WORKSPACE':
      return 'Unauthorized: Only the workspace owner can update settings';
    case 'DELETE_WORKSPACE':
      return 'Unauthorized: Only the workspace owner can delete this workspace';
    case 'MANAGE_PARTICIPANTS':
      return 'Unauthorized: Only workspace owners can manage collaborators';
    default:
      return 'Unauthorized: Insufficient workspace permissions';
  }
}

export interface WorkspaceParticipantRecord extends CodeWorkspaceParticipant {
  user?: { id: string; fullName: string; avatarUrl: string | null };
}

export interface WorkspaceRecord extends CodeWorkspace {
  creator?: { id: string; fullName: string; avatarUrl: string | null };
  session?: { id: string; title: string } | null;
  participants: WorkspaceParticipantRecord[];
  documents?: CodeDocument[];
}

export interface CodeWorkspaceAuthResult {
  workspace: WorkspaceRecord;
  participant: WorkspaceParticipantRecord;
  role: WorkspaceRole;
  isOwner: boolean;
  document?: CodeDocument;
}

export async function authorizeCodeWorkspaceAccess(
  userId: string,
  workspaceId: string,
  action: CodeWorkspaceAction,
  options?: {
    requireVerifiedEmail?: boolean;
    includeDetails?: boolean;
    includeDocuments?: boolean;
    documentId?: string;
  }
): Promise<CodeWorkspaceAuthResult> {
  if (!userId || !workspaceId) {
    throw new AppError('Unauthorized: Missing workspace context', HTTP_STATUS.UNAUTHORIZED);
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

  const workspace = await prisma.codeWorkspace.findUnique({
    where: { id: workspaceId },
    include: options?.includeDetails
      ? {
          creator: { select: { id: true, fullName: true, avatarUrl: true } },
          session: { select: { id: true, title: true } },
          participants: {
            include: {
              user: { select: { id: true, fullName: true, avatarUrl: true } },
            },
          },
          documents: {
            orderBy: { createdAt: 'asc' },
          },
        }
      : {
          participants: true,
          ...(options?.includeDocuments ? { documents: true } : {}),
        },
  });

  if (!workspace) {
    throw new AppError('Code workspace not found', HTTP_STATUS.NOT_FOUND);
  }

  const participant = (workspace.participants || []).find((p) => p.userId === userId);
  if (!participant) {
    throw new AppError('Access denied: You are not a collaborator in this workspace', HTTP_STATUS.FORBIDDEN);
  }

  const role = participant.role as WorkspaceRole;
  if (role !== 'OWNER' && role !== 'EDITOR' && role !== 'VIEWER') {
    throw new AppError('Access denied: Invalid workspace role', HTTP_STATUS.FORBIDDEN);
  }

  if (workspace.creatorId !== userId) {
    const blocked = await isBlockedBetween(userId, workspace.creatorId);
    if (blocked) {
      throw new AppError('Access denied: Block policy violation', HTTP_STATUS.FORBIDDEN);
    }
  }

  if (!ACTION_ALLOWED_ROLES[action].includes(role)) {
    throw new AppError(getDeniedRoleMessage(action), HTTP_STATUS.FORBIDDEN);
  }

  let verifiedDoc: CodeDocument | undefined = undefined;
  if (options?.documentId) {
    const inWorkspaceList = Array.isArray(workspace.documents)
      ? workspace.documents.find((d) => d.id === options.documentId && d.workspaceId === workspaceId)
      : undefined;

    verifiedDoc =
      inWorkspaceList ??
      (await prisma.codeDocument.findFirst({
        where: { id: options.documentId, workspaceId },
      })) ??
      undefined;

    if (!verifiedDoc || verifiedDoc.workspaceId !== workspaceId) {
      throw new AppError('Code document not found in this workspace', HTTP_STATUS.NOT_FOUND);
    }
  }

  return {
    workspace,
    participant,
    role,
    isOwner: role === 'OWNER',
    document: verifiedDoc,
  };
}
