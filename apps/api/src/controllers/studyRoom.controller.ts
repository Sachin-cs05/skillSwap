import type { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../utils/apiResponse.js';
import { HTTP_STATUS } from '@skillswap/shared';
import * as studyRoomService from '../services/studyRoom.service.js';
import { whiteboardSyncService } from '../services/whiteboardSync.service.js';
import { authorizeStudyRoomAccess } from '../services/studyRoomAuth.service.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  addStudyRoomParticipantBodySchema,
  createStudyRoomBodySchema,
  saveWhiteboardBodySchema,
  updateStudyRoomBodySchema,
  updateStudyRoomParticipantRoleBodySchema,
} from '../validations/studyRoom.validation.js';

export async function handleCreateStudyRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const parsed = createStudyRoomBodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid study room payload', HTTP_STATUS.BAD_REQUEST);
    }
    const result = await studyRoomService.createStudyRoom(userId, {
      ...parsed.data,
      description: parsed.data.description ?? undefined,
      sessionId: parsed.data.sessionId ?? undefined,
    });
    sendSuccess(res, result, HTTP_STATUS.CREATED);
  } catch (error) {
    next(error);
  }
}

export async function handleGetStudyRooms(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const { sessionId, activeOnly, page, limit } = req.query;

    const result = await studyRoomService.getStudyRooms(userId, {
      sessionId: sessionId as string | undefined,
      activeOnly: activeOnly !== undefined ? activeOnly === 'true' : undefined,
      page: page ? parseInt(page as string, 10) : undefined,
      limit: limit ? parseInt(limit as string, 10) : undefined,
    });

    sendSuccess(res, result, HTTP_STATUS.OK);
  } catch (error) {
    next(error);
  }
}

export async function handleGetStudyRoomById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const roomId = req.params.roomId as string;
    const result = await studyRoomService.getStudyRoomById(userId, roomId);
    sendSuccess(res, result, HTTP_STATUS.OK);
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateStudyRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const roomId = req.params.roomId as string;
    const parsed = updateStudyRoomBodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid update payload', HTTP_STATUS.BAD_REQUEST);
    }
    const result = await studyRoomService.updateStudyRoom(userId, roomId, {
      ...parsed.data,
      description: parsed.data.description ?? undefined,
    });
    sendSuccess(res, result, HTTP_STATUS.OK);
  } catch (error) {
    next(error);
  }
}

export async function handleJoinStudyRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const roomId = req.params.roomId as string;
    const result = await studyRoomService.joinStudyRoom(userId, roomId);
    sendSuccess(res, result, HTTP_STATUS.OK);
  } catch (error) {
    next(error);
  }
}

export async function handleLeaveStudyRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const roomId = req.params.roomId as string;
    const result = await studyRoomService.leaveStudyRoom(userId, roomId);
    sendSuccess(res, result, HTTP_STATUS.OK);
  } catch (error) {
    next(error);
  }
}

export async function handleEndStudyRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const roomId = req.params.roomId as string;
    const result = await studyRoomService.endStudyRoom(userId, roomId);
    sendSuccess(res, result, HTTP_STATUS.OK);
  } catch (error) {
    next(error);
  }
}

export async function handleAddParticipant(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const roomId = req.params.roomId as string;
    const parsed = addStudyRoomParticipantBodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid participant payload', HTTP_STATUS.BAD_REQUEST);
    }
    const result = await studyRoomService.addParticipant(userId, roomId, parsed.data);
    sendSuccess(res, result, HTTP_STATUS.CREATED);
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateParticipantRole(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const roomId = req.params.roomId as string;
    const participantId = req.params.participantId as string;
    const parsed = updateStudyRoomParticipantRoleBodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid participant role', HTTP_STATUS.BAD_REQUEST);
    }
    const result = await studyRoomService.updateParticipantRole(
      userId,
      roomId,
      participantId,
      parsed.data.role
    );
    sendSuccess(res, result, HTTP_STATUS.OK);
  } catch (error) {
    next(error);
  }
}

export async function handleRemoveParticipant(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const roomId = req.params.roomId as string;
    const participantId = req.params.participantId as string;
    const result = await studyRoomService.removeParticipant(userId, roomId, participantId);
    sendSuccess(res, result, HTTP_STATUS.OK);
  } catch (error) {
    next(error);
  }
}

// Whiteboard endpoints
export async function handleGetWhiteboard(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const roomId = req.params.roomId as string;
    const boardId = typeof req.query.boardId === 'string' ? req.query.boardId : undefined;
    await authorizeStudyRoomAccess(userId, roomId, 'VIEW_BOARD', {
      requireActive: false,
      boardId,
    });

    const board = await whiteboardSyncService.getOrCreateBoard(roomId, boardId);
    sendSuccess(
      res,
      {
        boardId: board.boardId,
        roomId: board.roomId,
        elements: board.elements,
        version: board.version,
        lastSavedAt: board.lastSavedAt,
      },
      HTTP_STATUS.OK
    );
  } catch (error) {
    next(error);
  }
}

export async function handleSaveWhiteboard(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const roomId = req.params.roomId as string;
    const parsed = saveWhiteboardBodySchema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid save payload', HTTP_STATUS.BAD_REQUEST);
    }

    const { boardId, description } = parsed.data;
    const { role } = await authorizeStudyRoomAccess(userId, roomId, 'SAVE_BOARD', {
      requireActive: true,
      boardId,
    });

    const result = await whiteboardSyncService.saveBoardNow(userId, roomId, boardId, description, role);
    sendSuccess(res, result, HTTP_STATUS.OK);
  } catch (error) {
    next(error);
  }
}

export async function handleGetWhiteboardRevisions(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const roomId = req.params.roomId as string;
    const boardId = typeof req.query.boardId === 'string' ? req.query.boardId : undefined;
    await authorizeStudyRoomAccess(userId, roomId, 'READ_REVISIONS', {
      requireActive: false,
      boardId,
    });

    const revisions = await whiteboardSyncService.getBoardRevisions(userId, roomId, boardId);
    sendSuccess(res, revisions, HTTP_STATUS.OK);
  } catch (error) {
    next(error);
  }
}

export async function handleRestoreWhiteboardRevision(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const roomId = req.params.roomId as string;
    const revisionId = req.params.revisionId as string;
    const boardId = typeof req.body?.boardId === 'string' ? req.body.boardId : undefined;

    const { role } = await authorizeStudyRoomAccess(userId, roomId, 'RESTORE_REVISION', {
      requireActive: true,
      boardId,
    });

    const board = await whiteboardSyncService.getOrCreateBoard(roomId, boardId);
    const result = await whiteboardSyncService.restoreRevision(userId, roomId, board.boardId, revisionId, role);
    sendSuccess(res, result, HTTP_STATUS.OK);
  } catch (error) {
    next(error);
  }
}
