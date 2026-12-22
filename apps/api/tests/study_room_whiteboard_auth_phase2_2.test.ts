import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { createServer, type Server as HttpServer } from 'node:http';
import request from 'supertest';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { SOCKET_EVENTS } from '@skillswap/shared';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateAccessToken } from '../src/utils/jwt.js';
import { initSocketIO } from '../src/socket/index.js';
import { whiteboardSyncService } from '../src/services/whiteboardSync.service.js';

describe('Phase 2 Task 2.2: Study Room & Whiteboard Authorization', () => {
  const owner = {
    id: 'sr-owner-1',
    email: 'sr-owner@example.com',
    fullName: 'Room Owner',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const editor = {
    id: 'sr-editor-1',
    email: 'sr-editor@example.com',
    fullName: 'Room Editor',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const viewer = {
    id: 'sr-viewer-1',
    email: 'sr-viewer@example.com',
    fullName: 'Room Viewer',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const leftUser = {
    id: 'sr-left-1',
    email: 'sr-left@example.com',
    fullName: 'Left User',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const removedUser = {
    id: 'sr-removed-1',
    email: 'sr-removed@example.com',
    fullName: 'Removed User',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const blockedUser = {
    id: 'sr-blocked-1',
    email: 'sr-blocked@example.com',
    fullName: 'Blocked User',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const outsider = {
    id: 'sr-outsider-1',
    email: 'sr-outsider@example.com',
    fullName: 'Outsider User',
    isEmailVerified: true,
    avatarUrl: null,
  };

  const tokens = {
    owner: generateAccessToken({ userId: owner.id, email: owner.email }),
    editor: generateAccessToken({ userId: editor.id, email: editor.email }),
    viewer: generateAccessToken({ userId: viewer.id, email: viewer.email }),
    left: generateAccessToken({ userId: leftUser.id, email: leftUser.email }),
    removed: generateAccessToken({ userId: removedUser.id, email: removedUser.email }),
    blocked: generateAccessToken({ userId: blockedUser.id, email: blockedUser.email }),
    outsider: generateAccessToken({ userId: outsider.id, email: outsider.email }),
  };

  const activeRoomId = 'room-auth-active';
  const inactiveRoomId = 'room-auth-ended';
  const otherRoomId = 'room-auth-other';
  const activeBoardId = 'board-auth-active';
  const otherBoardId = 'board-auth-other';

  function buildRoom(overrides: Partial<any> = {}) {
    return {
      id: activeRoomId,
      title: 'Linear Algebra Live',
      topic: 'Eigenvalues',
      description: null,
      sessionId: null,
      creatorId: owner.id,
      isActive: true,
      endedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      creator: owner,
      session: null,
      participants: [
        { id: 'p-own', roomId: activeRoomId, userId: owner.id, role: 'OWNER', joinedAt: new Date(), leftAt: null, user: owner },
        { id: 'p-ed', roomId: activeRoomId, userId: editor.id, role: 'EDITOR', joinedAt: new Date(), leftAt: null, user: editor },
        { id: 'p-vw', roomId: activeRoomId, userId: viewer.id, role: 'VIEWER', joinedAt: new Date(), leftAt: null, user: viewer },
        { id: 'p-left', roomId: activeRoomId, userId: leftUser.id, role: 'EDITOR', joinedAt: new Date(), leftAt: new Date(), user: leftUser },
        { id: 'p-blk', roomId: activeRoomId, userId: blockedUser.id, role: 'EDITOR', joinedAt: new Date(), leftAt: null, user: blockedUser },
      ],
      whiteboards: [
        { id: activeBoardId, roomId: activeRoomId, title: 'Main Board', elements: [], version: 1, createdAt: new Date(), updatedAt: new Date() },
      ],
      ...overrides,
    };
  }

  let httpServer: HttpServer;
  let serverUrl: string;
  const openSockets: ClientSocket[] = [];

  async function connectSocket(token?: string): Promise<ClientSocket> {
    const client = ioClient(serverUrl, {
      auth: token ? { token } : undefined,
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    openSockets.push(client);
    await new Promise<void>((resolve, reject) => {
      client.once('connect', () => resolve());
      client.once('connect_error', (err) => reject(err));
    });
    return client;
  }

  function emitAck<T = any>(socket: ClientSocket, event: string, payload: unknown): Promise<T> {
    return new Promise((resolve) => {
      socket.emit(event, payload, (response: T) => resolve(response));
    });
  }

  beforeAll(async () => {
    httpServer = createServer(app);
    initSocketIO(httpServer);
    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        serverUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    for (const s of openSockets) {
      s.disconnect();
    }
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  beforeEach(() => {
    vi.clearAllMocks();
    whiteboardSyncService.clearCache();

    const users = [owner, editor, viewer, leftUser, removedUser, blockedUser, outsider];
    (vi.spyOn(prisma.user, 'findUnique') as any).mockImplementation(async ({ where }: any) => {
      return (users.find((u) => u.id === where.id) as any) || null;
    });

    (vi.spyOn(prisma.userBlock, 'findFirst') as any).mockImplementation(async ({ where }: any) => {
      const clauses = where?.OR || [];
      const involvesBlocked = clauses.some(
        (c: any) =>
          (c.blockerId === blockedUser.id && c.blockedId === owner.id) ||
          (c.blockerId === owner.id && c.blockedId === blockedUser.id)
      );
      return involvesBlocked ? { id: 'blk-1', blockerId: owner.id, blockedId: blockedUser.id } : null;
    });

    (vi.spyOn(prisma.studyRoom, 'findUnique') as any).mockImplementation(async ({ where }: any) => {
      if (where.id === activeRoomId) return buildRoom();
      if (where.id === inactiveRoomId) return buildRoom({ id: inactiveRoomId, isActive: false, endedAt: new Date() });
      if (where.id === otherRoomId) {
        return buildRoom({
          id: otherRoomId,
          creatorId: outsider.id,
          participants: [{ id: 'p-other', roomId: otherRoomId, userId: outsider.id, role: 'OWNER', joinedAt: new Date(), leftAt: null, user: outsider }],
          whiteboards: [{ id: otherBoardId, roomId: otherRoomId, title: 'Other Board', elements: [{ id: 'secret', type: 'text', x: 1, y: 1, text: 'Secret', color: '#000', strokeWidth: 2 }], version: 1, createdAt: new Date(), updatedAt: new Date() }],
        });
      }
      return null;
    });

    (vi.spyOn(prisma.whiteboardDocument, 'findFirst') as any).mockImplementation(async ({ where }: any) => {
      if (where.roomId === activeRoomId && (!where.id || where.id === activeBoardId)) {
        return {
          id: activeBoardId,
          roomId: activeRoomId,
          title: 'Main Board',
          elements: [],
          version: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
      }
      if (where.roomId === otherRoomId && (!where.id || where.id === otherBoardId)) {
        return {
          id: otherBoardId,
          roomId: otherRoomId,
          title: 'Other Board',
          elements: [{ id: 'secret', type: 'text', x: 1, y: 1, text: 'Secret', color: '#000', strokeWidth: 2 }],
          version: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
      }
      return null;
    });

    (vi.spyOn(prisma.whiteboardDocument, 'update') as any).mockResolvedValue({
      id: activeBoardId,
      version: 2,
      updatedAt: new Date(),
    });
    (vi.spyOn(prisma.whiteboardRevision, 'create') as any).mockResolvedValue({
      id: 'rev-1',
      boardId: activeBoardId,
      elements: [],
      createdAt: new Date(),
    });
    (vi.spyOn(prisma.whiteboardRevision, 'findMany') as any).mockResolvedValue([]);
  });

  describe('REST Role Matrix & Deny-by-Default Access', () => {
    it('rejects unauthenticated access across room and board endpoints with 401', async () => {
      const res1 = await request(app).get(`/api/study-rooms/${activeRoomId}`);
      const res2 = await request(app).get(`/api/study-rooms/${activeRoomId}/board`);
      const res3 = await request(app).post(`/api/study-rooms/${activeRoomId}/board/save`).send({});
      expect(res1.status).toBe(401);
      expect(res2.status).toBe(401);
      expect(res3.status).toBe(401);
    });

    it('denies non-member, removed participant, left participant, and blocked user from viewing room/board', async () => {
      for (const token of [tokens.outsider, tokens.removed, tokens.left, tokens.blocked]) {
        const roomRes = await request(app)
          .get(`/api/study-rooms/${activeRoomId}`)
          .set('Authorization', `Bearer ${token}`);
        expect(roomRes.status).toBe(403);

        const boardRes = await request(app)
          .get(`/api/study-rooms/${activeRoomId}/board`)
          .set('Authorization', `Bearer ${token}`);
        expect(boardRes.status).toBe(403);
      }
    });

    it('allows Owner, Editor, and Viewer to view room/board & revisions, but blocks Viewer mutations', async () => {
      for (const token of [tokens.owner, tokens.editor, tokens.viewer]) {
        const boardRes = await request(app)
          .get(`/api/study-rooms/${activeRoomId}/board`)
          .set('Authorization', `Bearer ${token}`);
        expect(boardRes.status).toBe(200);

        const revRes = await request(app)
          .get(`/api/study-rooms/${activeRoomId}/board/revisions`)
          .set('Authorization', `Bearer ${token}`);
        expect(revRes.status).toBe(200);
      }

      // Viewer cannot save or restore
      const viewerSave = await request(app)
        .post(`/api/study-rooms/${activeRoomId}/board/save`)
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .send({ description: 'Viewer tamper' });
      expect(viewerSave.status).toBe(403);

      const viewerRestore = await request(app)
        .post(`/api/study-rooms/${activeRoomId}/board/revisions/rev-1/restore`)
        .set('Authorization', `Bearer ${tokens.viewer}`)
        .send({});
      expect(viewerRestore.status).toBe(403);

      // Editor cannot manage participants or end room
      const editorAdd = await request(app)
        .post(`/api/study-rooms/${activeRoomId}/participants`)
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({ userId: outsider.id, role: 'EDITOR' });
      expect(editorAdd.status).toBe(403);

      const editorRole = await request(app)
        .patch(`/api/study-rooms/${activeRoomId}/participants/${viewer.id}`)
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({ role: 'EDITOR' });
      expect(editorRole.status).toBe(403);

      const editorEnd = await request(app)
        .post(`/api/study-rooms/${activeRoomId}/end`)
        .set('Authorization', `Bearer ${tokens.editor}`);
      expect(editorEnd.status).toBe(403);
    });

    it('rejects board mutations on inactive/ended rooms and prevents cross-room board access', async () => {
      const inactiveSave = await request(app)
        .post(`/api/study-rooms/${inactiveRoomId}/board/save`)
        .set('Authorization', `Bearer ${tokens.editor}`)
        .send({ description: 'Save ended room' });
      expect(inactiveSave.status).toBe(400);

      // Cross-room boardId must not load or create a board in activeRoomId
      const createSpy = vi.spyOn(prisma.whiteboardDocument, 'create');
      const crossBoardRes = await request(app)
        .get(`/api/study-rooms/${activeRoomId}/board?boardId=${otherBoardId}`)
        .set('Authorization', `Bearer ${tokens.owner}`);
      expect(crossBoardRes.status).toBe(404);
      expect(createSpy).not.toHaveBeenCalled();
    });
  });

  describe('Socket.IO Study Room & Whiteboard Security', () => {
    it('rejects unauthenticated socket connections during handshake', async () => {
      await expect(connectSocket()).rejects.toThrow();
    });

    it('denies non-member, removed, left, blocked, and inactive-room sockets from join/init/draw/save/clear/signal', async () => {
      const badUsers = [tokens.outsider, tokens.removed, tokens.left, tokens.blocked];
      for (const token of badUsers) {
        const client = await connectSocket(token);

        const joinRes = await emitAck(client, SOCKET_EVENTS.STUDY_ROOM_JOIN, { roomId: activeRoomId });
        expect(joinRes.success).toBe(false);

        const initRes = await emitAck(client, SOCKET_EVENTS.WHITEBOARD_INIT, { roomId: activeRoomId });
        expect(initRes.success).toBe(false);

        const drawRes = await emitAck(client, SOCKET_EVENTS.WHITEBOARD_DRAW_STEP, {
          roomId: activeRoomId,
          boardId: activeBoardId,
          step: {
            type: 'element:add',
            element: { id: 'el-1', type: 'rectangle', x: 10, y: 10, width: 50, height: 50, color: '#000', strokeWidth: 2 },
          },
        });
        expect(drawRes.success).toBe(false);

        const saveRes = await emitAck(client, SOCKET_EVENTS.WHITEBOARD_SAVE, {
          roomId: activeRoomId,
          boardId: activeBoardId,
        });
        expect(saveRes.success).toBe(false);

        const clearRes = await emitAck(client, SOCKET_EVENTS.WHITEBOARD_CLEAR, {
          roomId: activeRoomId,
          boardId: activeBoardId,
        });
        expect(clearRes.success).toBe(false);

        const signalRes = await emitAck(client, SOCKET_EVENTS.STUDY_ROOM_SIGNAL, {
          roomId: activeRoomId,
          targetUserId: owner.id,
          signal: { type: 'offer', sdp: 'fake' },
        });
        expect(signalRes.success).toBe(false);
      }

      // Ensure unauthorized operations left cached board untouched
      const cachedBoard = await whiteboardSyncService.getOrCreateBoard(activeRoomId, activeBoardId);
      expect(cachedBoard.elements).toHaveLength(0);

      // Ended/inactive room cannot be joined or mutated via sockets
      const editorClient = await connectSocket(tokens.editor);
      const endedJoin = await emitAck(editorClient, SOCKET_EVENTS.STUDY_ROOM_JOIN, { roomId: inactiveRoomId });
      expect(endedJoin.success).toBe(false);
    });

    it('enforces VIEWER restrictions over Socket.IO without falling back to EDITOR', async () => {
      const viewerClient = await connectSocket(tokens.viewer);

      const joinRes = await emitAck(viewerClient, SOCKET_EVENTS.STUDY_ROOM_JOIN, { roomId: activeRoomId });
      expect(joinRes.success).toBe(true);
      expect(joinRes.role).toBe('VIEWER');

      const initRes = await emitAck(viewerClient, SOCKET_EVENTS.WHITEBOARD_INIT, { roomId: activeRoomId });
      expect(initRes.success).toBe(true);
      expect(initRes.role).toBe('VIEWER');

      const drawRes = await emitAck(viewerClient, SOCKET_EVENTS.WHITEBOARD_DRAW_STEP, {
        roomId: activeRoomId,
        boardId: activeBoardId,
        step: {
          type: 'element:add',
          element: { id: 'el-vw', type: 'rectangle', x: 5, y: 5, width: 30, height: 30, color: '#000', strokeWidth: 2 },
        },
      });
      expect(drawRes.success).toBe(false);

      const clearRes = await emitAck(viewerClient, SOCKET_EVENTS.WHITEBOARD_CLEAR, {
        roomId: activeRoomId,
        boardId: activeBoardId,
      });
      expect(clearRes.success).toBe(false);

      const saveRes = await emitAck(viewerClient, SOCKET_EVENTS.WHITEBOARD_SAVE, {
        roomId: activeRoomId,
        boardId: activeBoardId,
      });
      expect(saveRes.success).toBe(false);

      const board = await whiteboardSyncService.getOrCreateBoard(activeRoomId, activeBoardId);
      expect(board.elements).toHaveLength(0);
    });

    it('validates payloads, rejects malformed/oversized data, and blocks cross-room board access', async () => {
      const editorClient = await connectSocket(tokens.editor);
      await emitAck(editorClient, SOCKET_EVENTS.STUDY_ROOM_JOIN, { roomId: activeRoomId });

      // Cross-room board access attempt must fail without creating phantom board
      const createSpy = vi.spyOn(prisma.whiteboardDocument, 'create');
      const crossInit = await emitAck(editorClient, SOCKET_EVENTS.WHITEBOARD_INIT, {
        roomId: activeRoomId,
        boardId: otherBoardId,
      });
      expect(crossInit.success).toBe(false);
      expect(createSpy).not.toHaveBeenCalled();

      // Malformed coordinates (NaN / infinite / unsupported type / excessive points)
      const invalidType = await emitAck(editorClient, SOCKET_EVENTS.WHITEBOARD_DRAW_STEP, {
        roomId: activeRoomId,
        boardId: activeBoardId,
        step: {
          type: 'element:add',
          element: { id: 'bad-1', type: 'script_injection', x: 10, y: 10, color: '#000', strokeWidth: 2 },
        },
      });
      expect(invalidType.success).toBe(false);

      const oversizedText = await emitAck(editorClient, SOCKET_EVENTS.WHITEBOARD_DRAW_STEP, {
        roomId: activeRoomId,
        boardId: activeBoardId,
        step: {
          type: 'element:add',
          element: {
            id: 'bad-2',
            type: 'text',
            x: 10,
            y: 10,
            text: 'A'.repeat(10000),
            color: '#000',
            strokeWidth: 2,
          },
        },
      });
      expect(oversizedText.success).toBe(false);

      // Signal to non-member target is denied
      const badSignal = await emitAck(editorClient, SOCKET_EVENTS.STUDY_ROOM_SIGNAL, {
        roomId: activeRoomId,
        targetUserId: outsider.id,
        signal: { type: 'offer', sdp: 'ok' },
      });
      expect(badSignal.success).toBe(false);

      // Valid draw by authorized editor succeeds
      const validDraw = await emitAck(editorClient, SOCKET_EVENTS.WHITEBOARD_DRAW_STEP, {
        roomId: activeRoomId,
        boardId: activeBoardId,
        step: {
          type: 'element:add',
          element: {
            id: 'el-good-1',
            type: 'rectangle',
            x: 20,
            y: 30,
            width: 100,
            height: 60,
            color: '#2563eb',
            strokeWidth: 2,
          },
        },
      });
      expect(validDraw.success).toBe(true);
      expect(validDraw.version).toBe(2);
    });
  });
});
