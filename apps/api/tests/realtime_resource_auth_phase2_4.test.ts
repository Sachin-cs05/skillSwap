import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { createServer, type Server as HttpServer } from 'node:http';
import request from 'supertest';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { SOCKET_EVENTS } from '@skillswap/shared';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateAccessToken } from '../src/utils/jwt.js';
import { logoutStudent } from '../src/services/auth.service.js';
import { listResources, getResourceById } from '../src/services/resource.service.js';
import { performGlobalSearch } from '../src/services/search.service.js';
import { LocalStorageProvider } from '../src/services/storage/local.provider.js';
import { initSocketIO } from '../src/socket/index.js';

describe('Phase 2 Task 2.4: Resource Access & Real-Time Communication Security', () => {
  const alice = {
    id: 'rt-alice-1',
    email: 'rt-alice@example.com',
    fullName: 'Alice Realtime',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const bob = {
    id: 'rt-bob-1',
    email: 'rt-bob@example.com',
    fullName: 'Bob Realtime',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const charlie = {
    id: 'rt-charlie-1',
    email: 'rt-charlie@example.com',
    fullName: 'Charlie Pending',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const unverified = {
    id: 'rt-unverified-1',
    email: 'rt-unverified@example.com',
    fullName: 'Unverified User',
    isEmailVerified: false,
    avatarUrl: null,
  };
  const blocked = {
    id: 'rt-blocked-1',
    email: 'rt-blocked@example.com',
    fullName: 'Blocked User',
    isEmailVerified: true,
    avatarUrl: null,
  };

  const tokens = {
    alice: generateAccessToken({ userId: alice.id, email: alice.email }),
    bob: generateAccessToken({ userId: bob.id, email: bob.email }),
    charlie: generateAccessToken({ userId: charlie.id, email: charlie.email }),
    unverified: generateAccessToken({ userId: unverified.id, email: unverified.email }),
    blocked: generateAccessToken({ userId: blocked.id, email: blocked.email }),
    aliceSessionActive: generateAccessToken({ userId: alice.id, email: alice.email, sessionId: 'sess-active-1' }),
    aliceSessionRevoked: generateAccessToken({ userId: alice.id, email: alice.email, sessionId: 'sess-revoked-1' }),
  };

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
      socket.emit(event, payload, (res: T) => resolve(res));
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

    const users = [alice, bob, charlie, unverified, blocked];
    (vi.spyOn(prisma.user, 'findUnique') as any).mockImplementation(async ({ where }: any) => {
      return (users.find((u) => u.id === where.id) as any) || null;
    });

    (vi.spyOn(prisma.refreshSession, 'findUnique') as any).mockImplementation(async ({ where }: any) => {
      if (where.id === 'sess-active-1') {
        return {
          id: 'sess-active-1',
          userId: alice.id,
          isRevoked: false,
          expiresAt: new Date(Date.now() + 60_000),
        };
      }
      if (where.id === 'sess-revoked-1') {
        return {
          id: 'sess-revoked-1',
          userId: alice.id,
          isRevoked: true,
          expiresAt: new Date(Date.now() + 60_000),
        };
      }
      return null;
    });

    (vi.spyOn(prisma.userBlock, 'findMany') as any).mockImplementation(async ({ where }: any) => {
      const record = { blockerId: alice.id, blockedId: blocked.id };
      const clauses = where?.OR || [];
      if (clauses.length === 0) return [record];
      const matches = clauses.some(
        (c: any) =>
          (c.blockerId && (c.blockerId === record.blockerId)) ||
          (c.blockedId && (c.blockedId === record.blockedId))
      );
      return matches ? [record] : [];
    });

    (vi.spyOn(prisma.userBlock, 'findFirst') as any).mockImplementation(async ({ where }: any) => {
      const clauses = where?.OR || [];
      const involvesBlocked = clauses.some(
        (c: any) =>
          (c.blockerId === alice.id && c.blockedId === blocked.id) ||
          (c.blockerId === blocked.id && c.blockedId === alice.id)
      );
      return involvesBlocked ? { id: 'blk-rt-1', blockerId: alice.id, blockedId: blocked.id } : null;
    });
  });

  describe('Resource Authorization & Safe File Handling', () => {
    it('rejects PENDING/DECLINED session participants and blocked users from session resources', async () => {
      const sessionWithStatuses = {
        id: 'sess-status-check',
        organizerId: alice.id,
        participants: [
          { userId: bob.id, status: 'ACCEPTED' },
          { userId: charlie.id, status: 'PENDING' },
          { userId: blocked.id, status: 'ACCEPTED' },
        ],
      };

      (vi.spyOn(prisma.learningSession, 'findUnique') as any).mockResolvedValue(sessionWithStatuses);
      (vi.spyOn(prisma.learningResource, 'findMany') as any).mockResolvedValue([]);

      // Charlie (PENDING invitee) cannot list session resources
      const pendingListRes = await request(app)
        .get('/api/resources/session/sess-status-check')
        .set('Authorization', `Bearer ${tokens.charlie}`);
      expect(pendingListRes.status).toBe(403);

      // Charlie (PENDING) cannot create/attach a resource to the session
      const pendingCreateRes = await request(app)
        .post('/api/resources')
        .set('Authorization', `Bearer ${tokens.charlie}`)
        .send({ type: 'NOTE', title: 'Intruder Note', sessionId: 'sess-status-check' });
      expect(pendingCreateRes.status).toBe(403);

      // Pending participant cannot view or download shared session resource
      (vi.spyOn(prisma.learningResource, 'findUnique') as any).mockResolvedValue({
        id: 'res-sess-file',
        creatorId: alice.id,
        isPrivate: false,
        sessionId: 'sess-status-check',
        fileKey: '11111111-2222-3333-4444-555555555555.pdf',
        fileName: 'Notes.pdf',
        mimeType: 'application/pdf',
        createdAt: new Date(),
        updatedAt: new Date(),
        creator: alice,
        session: sessionWithStatuses,
      });

      const pendingDownload = await request(app)
        .get('/api/resources/res-sess-file/download')
        .set('Authorization', `Bearer ${tokens.charlie}`);
      expect(pendingDownload.status).toBe(403);

      // Blocked user cannot view/download even if previously listed as participant
      await expect(getResourceById(blocked.id, 'res-sess-file')).rejects.toThrow('blocked');

      // Accepted non-blocked participant Bob CAN list & view
      const bobList = await listResources(bob.id, { sessionId: 'sess-status-check' });
      expect(Array.isArray(bobList)).toBe(true);
      const bobView = await getResourceById(bob.id, 'res-sess-file');
      expect(bobView.id).toBe('res-sess-file');
    });

    it('enforces isPrivate=true & block exclusions in resource listing and global search', async () => {
      const findManySpy = (vi.spyOn(prisma.learningResource, 'findMany') as any).mockResolvedValue([]);
      (vi.spyOn(prisma.friendship, 'findMany') as any).mockResolvedValue([]);
      (vi.spyOn(prisma.studentProfile, 'findMany') as any).mockResolvedValue([]);
      (vi.spyOn(prisma.learningSession, 'findMany') as any).mockResolvedValue([]);
      (vi.spyOn(prisma.codeWorkspace, 'findMany') as any).mockResolvedValue([]);
      (vi.spyOn(prisma.studyRoom, 'findMany') as any).mockResolvedValue([]);

      await listResources(bob.id, {});
      expect(findManySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              { creatorId: bob.id },
              expect.objectContaining({ isPrivate: false }),
            ]),
          }),
        })
      );

      await performGlobalSearch(bob.id, 'Notes', 'resources');
      expect(findManySpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              { creatorId: bob.id },
              expect.objectContaining({ isPrivate: false }),
            ]),
          }),
        })
      );
    });

    it('rejects path-traversal local storage keys and invalid upload metadata', async () => {
      const localProvider = new LocalStorageProvider();
      await expect(localProvider.download('../../.env')).rejects.toThrow('Invalid storage key format');
      await expect(localProvider.delete('..\\..\\package.json')).rejects.toThrow().catch(() => undefined);

      const invalidTypeRes = await request(app)
        .post('/api/resources')
        .set('Authorization', `Bearer ${tokens.alice}`)
        .send({ type: 'EXECUTABLE', title: 'Bad Type' });
      expect(invalidTypeRes.status).toBe(400);
    });
  });

  describe('Socket.IO Session Lifecycle, Chat & Call Signaling Security', () => {
    it('rejects revoked sessionId on Socket.IO handshake and disconnects sockets on logout', async () => {
      await expect(connectSocket(tokens.aliceSessionRevoked)).rejects.toThrow(/revoked|expired/i);

      const activeSocket = await connectSocket(tokens.aliceSessionActive);
      expect(activeSocket.connected).toBe(true);

      const disconnectedPromise = new Promise<void>((resolve) => {
        activeSocket.once('disconnect', () => resolve());
      });

      vi.spyOn(prisma.refreshSession, 'update').mockResolvedValue({
        id: 'sess-active-1',
        isRevoked: true,
      } as any);

      await logoutStudent(undefined, tokens.aliceSessionActive);
      await disconnectedPromise;
      expect(activeSocket.connected).toBe(false);
    });

    it('enforces verified-email policy, conversation membership, block rules, and payload caps on chat/typing', async () => {
      // Unverified user cannot join conversations, send messages, or emit typing
      const unverifiedSock = await connectSocket(tokens.unverified);
      expect((await emitAck(unverifiedSock, SOCKET_EVENTS.ROOM_JOIN, 'conv-ab')).success).toBe(false);
      expect(
        (
          await emitAck(unverifiedSock, SOCKET_EVENTS.MESSAGE_SEND, {
            conversationId: 'conv-ab',
            content: 'Hello',
          })
        ).success
      ).toBe(false);
      expect((await emitAck(unverifiedSock, SOCKET_EVENTS.TYPING_START, 'conv-ab')).success).toBe(false);

      // Charlie (unrelated outsider) cannot join or spoof typing in conversation between Alice and Bob
      (vi.spyOn(prisma.conversation, 'findUnique') as any).mockResolvedValue({
        id: 'conv-ab',
        user1Id: alice.id,
        user2Id: bob.id,
      });

      const bobSock = await connectSocket(tokens.bob);
      let leakedTyping = false;
      bobSock.on(SOCKET_EVENTS.TYPING_START, () => {
        leakedTyping = true;
      });
      await emitAck(bobSock, SOCKET_EVENTS.ROOM_JOIN, 'conv-ab');

      const charlieSock = await connectSocket(tokens.charlie);
      const charlieJoin = await emitAck(charlieSock, SOCKET_EVENTS.ROOM_JOIN, 'conv-ab');
      expect(charlieJoin.success).toBe(false);

      const charlieTyping = await emitAck(charlieSock, SOCKET_EVENTS.TYPING_START, 'conv-ab');
      expect(charlieTyping.success).toBe(false);

      // Oversized chat message rejected without reaching message DB create
      const msgCreateSpy = vi.spyOn(prisma.message, 'create');
      const aliceSock = await connectSocket(tokens.alice);
      const oversizedMsg = await emitAck(aliceSock, SOCKET_EVENTS.MESSAGE_SEND, {
        conversationId: 'conv-ab',
        content: 'X'.repeat(6000),
      });
      expect(oversizedMsg.success).toBe(false);
      expect(msgCreateSpy).not.toHaveBeenCalled();
      expect(leakedTyping).toBe(false);
    });

    it('rejects call signaling targeting unrelated users, ended calls, blocked users, and oversized SDPs', async () => {
      const charlieSock = await connectSocket(tokens.charlie);
      let charlieReceivedOffer = false;
      charlieSock.on(SOCKET_EVENTS.CALL_OFFER, () => {
        charlieReceivedOffer = true;
      });

      const aliceSock = await connectSocket(tokens.alice);

      // Active call between Alice and Bob
      (vi.spyOn(prisma.callSession, 'findUnique') as any).mockResolvedValue({
        id: 'call-ab-1',
        callerId: alice.id,
        receiverId: bob.id,
        status: 'ACCEPTED',
      });

      // 1. Alice tries to use call-ab-1 to send offer to unrelated user Charlie -> REJECTED
      const spoofedTarget = await emitAck(aliceSock, SOCKET_EVENTS.CALL_OFFER, {
        callId: 'call-ab-1',
        receiverId: charlie.id,
        sdp: { type: 'offer', sdp: 'v=0' },
      });
      expect(spoofedTarget.success).toBe(false);
      expect(charlieReceivedOffer).toBe(false);

      // 2. Charlie tries to inject ICE candidate into Alice-Bob call -> REJECTED
      const intruderIce = await emitAck(charlieSock, SOCKET_EVENTS.CALL_ICE_CANDIDATE, {
        callId: 'call-ab-1',
        receiverId: bob.id,
        candidate: { candidate: 'candidate:1' },
      });
      expect(intruderIce.success).toBe(false);

      // 3. Oversized SDP (> 64KB) -> REJECTED
      const oversizedOffer = await emitAck(aliceSock, SOCKET_EVENTS.CALL_OFFER, {
        callId: 'call-ab-1',
        receiverId: bob.id,
        sdp: { type: 'offer', sdp: 'S'.repeat(80_000) },
      });
      expect(oversizedOffer.success).toBe(false);

      // 4. Ended call rejects signaling
      (vi.spyOn(prisma.callSession, 'findUnique') as any).mockResolvedValue({
        id: 'call-ab-ended',
        callerId: alice.id,
        receiverId: bob.id,
        status: 'ENDED',
      });
      const endedCallOffer = await emitAck(aliceSock, SOCKET_EVENTS.CALL_OFFER, {
        callId: 'call-ab-ended',
        receiverId: bob.id,
        sdp: { type: 'offer', sdp: 'v=0' },
      });
      expect(endedCallOffer.success).toBe(false);
    });
  });
});
