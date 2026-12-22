import { prisma } from '../config/prisma.js';
import type { Prisma } from '@prisma/client';
import { logger } from '../utils/logger.js';
import { AppError } from '../middleware/errorHandler.js';
import { HTTP_STATUS } from '@skillswap/shared';
import type {
  WhiteboardElement,
  WhiteboardRevisionDto,
  StudyRoomRole,
} from '@skillswap/shared';

import { getSocketIO } from '../socket/index.js';
import { SOCKET_EVENTS } from '@skillswap/shared';

interface ActiveBoardState {
  roomId: string;
  boardId: string;
  elements: WhiteboardElement[];
  version: number;
  editSeq: number;
  retryCount: number;
  lastActivity: number;
  lastSavedAt: Date;
  dirty: boolean;
  recentOpIds: string[];
  saveTimer?: NodeJS.Timeout;
}

const MAX_ELEMENTS_PER_BOARD = 2000;
const MAX_ACTIVE_BOARDS_CACHE = 100;
const BOARD_IDLE_EVICT_MS = 30 * 60 * 1000;
const MAX_BOARD_AUTOSAVE_RETRIES = 3;
const MAX_RECENT_OP_IDS = 200;

export class WhiteboardSyncService {
  private activeBoards = new Map<string, ActiveBoardState>(); // key: roomId:boardId or roomId
  private initInFlight = new Map<string, Promise<ActiveBoardState>>();

  public getActiveBoard(roomId: string, boardId?: string): ActiveBoardState | undefined {
    const key = boardId ? `${roomId}:${boardId}` : roomId;
    const state = this.activeBoards.get(key);
    if (state && state.roomId !== roomId) {
      return undefined;
    }
    return state;
  }

  public async getOrCreateBoard(
    roomId: string,
    boardId?: string,
    allowCreate = true
  ): Promise<ActiveBoardState> {
    const key = boardId ? `${roomId}:${boardId}` : roomId;
    const existing = this.activeBoards.get(key);
    if (existing && existing.roomId === roomId) {
      existing.lastActivity = Date.now();
      return existing;
    }

    const pending = this.initInFlight.get(key);
    if (pending) {
      return pending;
    }

    const initPromise = this.initializeBoard(roomId, boardId, allowCreate);
    this.initInFlight.set(key, initPromise);
    try {
      return await initPromise;
    } finally {
      this.initInFlight.delete(key);
    }
  }

  private pruneIdleBoards(): void {
    if (this.activeBoards.size <= MAX_ACTIVE_BOARDS_CACHE) return;
    const cutoff = Date.now() - BOARD_IDLE_EVICT_MS;
    for (const [key, state] of this.activeBoards.entries()) {
      if (!state.dirty && state.lastActivity < cutoff) {
        if (state.saveTimer) clearTimeout(state.saveTimer);
        this.activeBoards.delete(key);
      }
    }
  }

  private async initializeBoard(
    roomId: string,
    boardId?: string,
    allowCreate = true
  ): Promise<ActiveBoardState> {
    this.pruneIdleBoards();

    // Load from database strictly scoped to roomId
    const where: { roomId: string; id?: string } = { roomId };
    if (boardId) {
      where.id = boardId;
    }

    let boardDoc = await prisma.whiteboardDocument.findFirst({
      where,
      orderBy: { createdAt: 'asc' },
    });

    if (!boardDoc) {
      // Never auto-create a board when an explicit boardId was requested
      if (boardId) {
        throw new AppError('Whiteboard not found in this study room', HTTP_STATUS.NOT_FOUND);
      }
      if (!allowCreate) {
        throw new AppError('Whiteboard not found in this study room', HTTP_STATUS.NOT_FOUND);
      }

      // Create default whiteboard document only when no explicit boardId was given
      boardDoc = await prisma.whiteboardDocument.create({
        data: {
          roomId,
          title: 'Main Board',
          elements: [],
          version: 1,
        },
      });
    }

    const resolvedRoomId = boardDoc.roomId || roomId;
    if (resolvedRoomId !== roomId) {
      throw new AppError('Whiteboard does not belong to this study room', HTTP_STATUS.FORBIDDEN);
    }

    const state: ActiveBoardState = {
      roomId: resolvedRoomId,
      boardId: boardDoc.id,
      elements: (Array.isArray(boardDoc.elements) ? boardDoc.elements : []) as unknown as WhiteboardElement[],
      version: boardDoc.version || 1,
      editSeq: 0,
      retryCount: 0,
      lastActivity: Date.now(),
      lastSavedAt: boardDoc.updatedAt || new Date(),
      dirty: false,
      recentOpIds: [],
    };

    this.activeBoards.set(`${roomId}:${boardDoc.id}`, state);
    if (!boardId) {
      this.activeBoards.set(roomId, state);
    }

    return state;
  }

  public async applyDrawStep(
    userId: string,
    roomId: string,
    boardId: string,
    step: {
      type: 'element:add' | 'element:update' | 'element:delete' | 'clear';
      element?: WhiteboardElement;
      elementId?: string;
      opId?: string;
    },
    role: StudyRoomRole
  ): Promise<{ elements: WhiteboardElement[]; version: number; deduplicated?: boolean }> {
    if (role !== 'OWNER' && role !== 'EDITOR') {
      throw new AppError('Unauthorized: Viewers cannot modify the whiteboard', HTTP_STATUS.FORBIDDEN);
    }

    const board = await this.getOrCreateBoard(roomId, boardId);

    // Deduplicate retried operations by opId
    if (step.opId) {
      if (board.recentOpIds.includes(step.opId)) {
        return { elements: board.elements, version: board.version, deduplicated: true };
      }
      board.recentOpIds.push(step.opId);
      if (board.recentOpIds.length > MAX_RECENT_OP_IDS) {
        board.recentOpIds.shift();
      }
    }

    switch (step.type) {
      case 'element:add': {
        if (step.element) {
          // Check if element already exists to avoid duplication
          const idx = board.elements.findIndex((e) => e.id === step.element!.id);
          if (idx >= 0) {
            board.elements[idx] = step.element;
          } else {
            if (board.elements.length >= MAX_ELEMENTS_PER_BOARD) {
              throw new AppError(
                `Whiteboard element limit (${MAX_ELEMENTS_PER_BOARD}) reached`,
                HTTP_STATUS.BAD_REQUEST
              );
            }
            board.elements.push(step.element);
          }
        }
        break;
      }
      case 'element:update': {
        if (step.element) {
          const idx = board.elements.findIndex((e) => e.id === step.element!.id);
          if (idx >= 0) {
            board.elements[idx] = step.element;
          } else {
            if (board.elements.length >= MAX_ELEMENTS_PER_BOARD) {
              throw new AppError(
                `Whiteboard element limit (${MAX_ELEMENTS_PER_BOARD}) reached`,
                HTTP_STATUS.BAD_REQUEST
              );
            }
            board.elements.push(step.element);
          }
        }
        break;
      }
      case 'element:delete': {
        const idToDelete = step.elementId || step.element?.id;
        if (idToDelete) {
          board.elements = board.elements.filter((e) => e.id !== idToDelete);
        }
        break;
      }
      case 'clear': {
        board.elements = [];
        break;
      }
    }

    board.version += 1;
    board.editSeq += 1;
    board.retryCount = 0;
    board.lastActivity = Date.now();
    board.dirty = true;

    this.scheduleBoardAutosave(board);

    return { elements: board.elements, version: board.version };
  }

  private scheduleBoardAutosave(board: ActiveBoardState, delayMs = 2500): void {
    if (board.saveTimer) {
      clearTimeout(board.saveTimer);
    }
    board.saveTimer = setTimeout(() => {
      this.persistBoard(board)
        .then((updated) => {
          board.retryCount = 0;
          try {
            const io = getSocketIO();
            if (io) {
              io.to(`study_room:${board.roomId}`).emit(SOCKET_EVENTS.WHITEBOARD_SAVED, {
                roomId: board.roomId,
                boardId: board.boardId,
                version: updated.version,
                savedAt: updated.updatedAt.toISOString(),
              });
            }
          } catch {
            // Non-blocking
          }
        })
        .catch((err) => {
          logger.error(`Error auto-saving whiteboard for room ${board.roomId}:`, err);
          if (board.dirty && board.retryCount < MAX_BOARD_AUTOSAVE_RETRIES) {
            board.retryCount += 1;
            this.scheduleBoardAutosave(board, 2500 * board.retryCount);
          }
        });
    }, delayMs);
  }

  public async saveBoardNow(
    userId: string,
    roomId: string,
    boardId?: string,
    description?: string,
    role?: StudyRoomRole
  ): Promise<{ version: number; savedAt: string }> {
    if (role && role !== 'OWNER' && role !== 'EDITOR') {
      throw new AppError('Unauthorized: Viewers cannot save whiteboard', HTTP_STATUS.FORBIDDEN);
    }

    const board = await this.getOrCreateBoard(roomId, boardId);
    if (board.saveTimer) {
      clearTimeout(board.saveTimer);
      board.saveTimer = undefined;
    }

    const updated = await this.persistBoard(board);

    // Also record a WhiteboardRevision snapshot
    await prisma.whiteboardRevision.create({
      data: {
        boardId: board.boardId,
        elements: board.elements as unknown as Prisma.InputJsonValue,
        description: description?.trim() || `Manual checkpoint version ${board.version}`,
        createdById: userId,
      },
    });

    return {
      version: updated.version,
      savedAt: updated.updatedAt.toISOString(),
    };
  }

  public async getBoardRevisions(
    userId: string,
    roomId: string,
    boardId?: string
  ): Promise<WhiteboardRevisionDto[]> {
    const board = await this.getOrCreateBoard(roomId, boardId);

    const revisions = await prisma.whiteboardRevision.findMany({
      where: { boardId: board.boardId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: {
        createdBy: { select: { id: true, fullName: true, avatarUrl: true } },
      },
    });

    return revisions.map((r) => ({
      id: r.id,
      boardId: r.boardId,
      elements: (Array.isArray(r.elements) ? r.elements : []) as unknown as WhiteboardElement[],
      description: r.description,
      createdById: r.createdById,
      createdAt: r.createdAt.toISOString(),
      createdBy: r.createdBy
        ? {
            id: r.createdBy.id,
            fullName: r.createdBy.fullName,
            avatarUrl: r.createdBy.avatarUrl || null,
          }
        : undefined,
    }));
  }

  public async restoreRevision(
    userId: string,
    roomId: string,
    boardId: string,
    revisionId: string,
    role: StudyRoomRole
  ): Promise<{ elements: WhiteboardElement[]; version: number }> {
    if (role !== 'OWNER' && role !== 'EDITOR') {
      throw new AppError('Unauthorized: Viewers cannot restore revisions', HTTP_STATUS.FORBIDDEN);
    }

    const board = await this.getOrCreateBoard(roomId, boardId);

    const revision = await prisma.whiteboardRevision.findUnique({
      where: { id: revisionId },
    });

    if (!revision || revision.boardId !== board.boardId) {
      throw new AppError('Revision not found', HTTP_STATUS.NOT_FOUND);
    }
    board.elements = (Array.isArray(revision.elements) ? revision.elements : []) as unknown as WhiteboardElement[];
    board.version += 1;
    board.editSeq += 1;
    board.dirty = true;

    // Immediately persist and record new revision for the restore
    await this.persistBoard(board);

    await prisma.whiteboardRevision.create({
      data: {
        boardId: board.boardId,
        elements: board.elements as unknown as Prisma.InputJsonValue,
        description: `Restored to revision from ${revision.createdAt.toLocaleTimeString()}`,
        createdById: userId,
      },
    });

    // Authoritative broadcast to all connected room clients so they converge immediately
    try {
      const io = getSocketIO();
      if (io) {
        io.to(`study_room:${roomId}`).emit(SOCKET_EVENTS.WHITEBOARD_ELEMENTS_UPDATE, {
          roomId,
          boardId: board.boardId,
          elements: board.elements,
          version: board.version,
        });
      }
    } catch {
      // Non-blocking broadcast
    }

    return { elements: board.elements, version: board.version };
  }

  public evictRoom(roomId: string): void {
    for (const [key, state] of this.activeBoards.entries()) {
      if (state.roomId === roomId || key === roomId || key.startsWith(`${roomId}:`)) {
        if (state.saveTimer) {
          clearTimeout(state.saveTimer);
          state.saveTimer = undefined;
        }
        this.activeBoards.delete(key);
      }
    }
  }

  private async persistBoard(board: ActiveBoardState) {
    const seqAtStart = board.editSeq;
    const updated = await prisma.whiteboardDocument.update({
      where: { id: board.boardId },
      data: {
        elements: board.elements as unknown as Prisma.InputJsonValue,
        version: board.version,
      },
    });
    if (board.editSeq === seqAtStart) {
      board.dirty = false;
    } else {
      board.dirty = true;
      this.scheduleBoardAutosave(board);
    }
    board.lastSavedAt = updated.updatedAt;
    return updated;
  }

  public async flushAll(): Promise<void> {
    logger.info('Flushing all active whiteboard documents to PostgreSQL...');
    for (const board of this.activeBoards.values()) {
      if (board.dirty) {
        if (board.saveTimer) {
          clearTimeout(board.saveTimer);
          board.saveTimer = undefined;
        }
        try {
          await this.persistBoard(board);
        } catch (err) {
          logger.error(`Failed to flush whiteboard ${board.boardId}:`, err);
        }
      }
    }
  }

  public clearCache(): void {
    for (const board of this.activeBoards.values()) {
      if (board.saveTimer) {
        clearTimeout(board.saveTimer);
      }
    }
    this.activeBoards.clear();
  }
}

export const whiteboardSyncService = new WhiteboardSyncService();
