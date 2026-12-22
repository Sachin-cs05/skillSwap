import { describe, it, expect, vi, beforeEach } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { whiteboardSyncService } from '../src/services/whiteboardSync.service.js';

describe('Task 6.4 — Collaborative Whiteboard Synchronization & Reliability', () => {
  const roomId = 'room-64-1111';
  const boardId = 'board-64-2222';
  const ownerId = 'owner-64';
  const editorId = 'editor-64';
  const viewerId = 'viewer-64';

  beforeEach(() => {
    vi.restoreAllMocks();
    whiteboardSyncService.clearCache();
  });

  it('coalesces concurrent getOrCreateBoard calls so duplicate boards are never created', async () => {
    const findFirstSpy = vi.spyOn(prisma.whiteboardDocument, 'findFirst').mockImplementation((async () => {
      await new Promise((r) => setTimeout(r, 30));
      return null;
    }) as any);

    const createSpy = vi.spyOn(prisma.whiteboardDocument, 'create').mockResolvedValue({
      id: boardId,
      roomId,
      title: 'Main Board',
      elements: [],
      version: 1,
      updatedAt: new Date(),
    } as any);

    const [b1, b2, b3] = await Promise.all([
      whiteboardSyncService.getOrCreateBoard(roomId),
      whiteboardSyncService.getOrCreateBoard(roomId),
      whiteboardSyncService.getOrCreateBoard(roomId),
    ]);

    expect(findFirstSpy).toHaveBeenCalledTimes(1);
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(b1).toBe(b2);
    expect(b2).toBe(b3);
  });

  it('preserves concurrent elements from two editors, deduplicates retried opId, and rejects viewers', async () => {
    vi.spyOn(prisma.whiteboardDocument, 'findFirst').mockResolvedValue({
      id: boardId,
      roomId,
      title: 'Main Board',
      elements: [],
      version: 1,
      updatedAt: new Date(),
    } as any);

    const elA = { id: 'el-a', type: 'rectangle' as const, x: 10, y: 10, width: 40, height: 40, color: '#111', strokeWidth: 2 };
    const elB = { id: 'el-b', type: 'circle' as const, x: 80, y: 80, width: 30, height: 30, color: '#4F46E5', strokeWidth: 2 };

    const r1 = await whiteboardSyncService.applyDrawStep(
      ownerId,
      roomId,
      boardId,
      { type: 'element:add', element: elA, opId: 'op-a-1' },
      'OWNER'
    );
    expect(r1.version).toBe(2);
    expect(r1.elements).toHaveLength(1);

    // Retry same opId -> deduplicated, version stays 2
    const r1Retry = await whiteboardSyncService.applyDrawStep(
      ownerId,
      roomId,
      boardId,
      { type: 'element:add', element: elA, opId: 'op-a-1' },
      'OWNER'
    );
    expect(r1Retry.deduplicated).toBe(true);
    expect(r1Retry.version).toBe(2);

    // Second editor adds elB concurrently -> both elA and elB exist
    const r2 = await whiteboardSyncService.applyDrawStep(
      editorId,
      roomId,
      boardId,
      { type: 'element:add', element: elB, opId: 'op-b-1' },
      'EDITOR'
    );
    expect(r2.version).toBe(3);
    expect(r2.elements.map((e) => e.id)).toEqual(['el-a', 'el-b']);

    // Viewer cannot draw
    await expect(
      whiteboardSyncService.applyDrawStep(
        viewerId,
        roomId,
        boardId,
        { type: 'element:delete', elementId: 'el-a' },
        'VIEWER'
      )
    ).rejects.toThrow(/Viewers cannot modify/i);
  });

  it('retains dirty flag if a draw step arrives while persistBoard is in-flight', async () => {
    vi.spyOn(prisma.whiteboardDocument, 'findFirst').mockResolvedValue({
      id: boardId,
      roomId,
      title: 'Main Board',
      elements: [],
      version: 1,
      updatedAt: new Date(),
    } as any);

    await whiteboardSyncService.applyDrawStep(
      ownerId,
      roomId,
      boardId,
      { type: 'element:add', element: { id: 'e1', type: 'pen', points: [{ x: 1, y: 1 }], color: '#000', strokeWidth: 2 } },
      'OWNER'
    );

    let resolveUpdate!: (v: any) => void;
    vi.spyOn(prisma.whiteboardDocument, 'update').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        }) as any
    );

    const board = whiteboardSyncService.getActiveBoard(roomId, boardId)!;
    const persistPromise = (whiteboardSyncService as any).persistBoard(board);

    // Concurrent step while DB write is awaiting
    await whiteboardSyncService.applyDrawStep(
      editorId,
      roomId,
      boardId,
      { type: 'element:add', element: { id: 'e2', type: 'pen', points: [{ x: 5, y: 5 }], color: '#000', strokeWidth: 2 } },
      'EDITOR'
    );

    resolveUpdate({ version: 2, updatedAt: new Date() });
    await persistPromise;

    expect(board.dirty).toBe(true);
    if (board.saveTimer) clearTimeout(board.saveTimer);
  });

  it('restores revision authoritatively and increments board version', async () => {
    vi.spyOn(prisma.whiteboardDocument, 'findFirst').mockResolvedValue({
      id: boardId,
      roomId,
      title: 'Main Board',
      elements: [{ id: 'temp', type: 'text', x: 0, y: 0, text: 'temp', color: '#000', strokeWidth: 2 }],
      version: 4,
      updatedAt: new Date(),
    } as any);
    vi.spyOn(prisma.whiteboardRevision, 'findUnique').mockResolvedValue({
      id: 'wb-rev-1',
      boardId,
      elements: [{ id: 'restored-el', type: 'rectangle', x: 20, y: 20, width: 50, height: 50, color: '#111', strokeWidth: 2 }],
      createdAt: new Date(),
    } as any);
    vi.spyOn(prisma.whiteboardDocument, 'update').mockResolvedValue({
      id: boardId,
      version: 5,
      updatedAt: new Date(),
    } as any);
    vi.spyOn(prisma.whiteboardRevision, 'create').mockResolvedValue({ id: 'wb-rev-2' } as any);

    const restored = await whiteboardSyncService.restoreRevision(ownerId, roomId, boardId, 'wb-rev-1', 'OWNER');
    expect(restored.version).toBe(5);
    expect(restored.elements).toHaveLength(1);
    expect(restored.elements[0].id).toBe('restored-el');
  });
});
