import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import http from 'node:http';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateAccessToken } from '../src/utils/jwt.js';
import { initSocketIO, isUserOnline } from '../src/socket/index.js';
import { COOKIE_ACCESS_NAME } from '../src/utils/cookies.js';
import { SOCKET_EVENTS } from '@skillswap/shared';

describe('Task 6.1 — Real-Time Chat Reliability', () => {
  const alice = {
    id: 'user-alice-61',
    email: 'alice61@college.edu',
    fullName: 'Alice Walker',
    isEmailVerified: true,
    avatarUrl: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    passwordHash: 'hashed',
  };

  const bob = {
    id: 'user-bob-61',
    email: 'bob61@college.edu',
    fullName: 'Bob Smith',
    isEmailVerified: true,
    avatarUrl: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    passwordHash: 'hashed',
  };

  const charlie = {
    id: 'user-charlie-61',
    email: 'charlie61@college.edu',
    fullName: 'Charlie Outsider',
    isEmailVerified: true,
    avatarUrl: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    passwordHash: 'hashed',
  };

  const convId = '11111111-1111-4111-8111-111111111111';
  const mockConversation = {
    id: convId,
    user1Id: alice.id,
    user2Id: bob.id,
    lastMessageAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    user1: alice,
    user2: bob,
  };

  const tokenAlice = generateAccessToken({ userId: alice.id, email: alice.email });
  const tokenBob = generateAccessToken({ userId: bob.id, email: bob.email });
  const tokenCharlie = generateAccessToken({ userId: charlie.id, email: charlie.email });

  beforeEach(() => {
    vi.restoreAllMocks();
    (vi.spyOn(prisma.user, 'findUnique') as any).mockImplementation(async ({ where }: any) => {
      if (where?.id === alice.id) return alice as any;
      if (where?.id === bob.id) return bob as any;
      if (where?.id === charlie.id) return charlie as any;
      return null;
    });
    vi.spyOn(prisma.userBlock, 'findFirst').mockResolvedValue(null);
    vi.spyOn(prisma.userBlock, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.notification, 'create').mockResolvedValue({ id: 'notif-1' } as any);
  });

  it('prevents duplicate messages across concurrent retries with the same clientTempId', async () => {
    vi.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
    let storedMsg: any = null;
    let createCalls = 0;

    vi.spyOn(prisma.message, 'findFirst').mockImplementation((async () => storedMsg) as any);
    vi.spyOn(prisma, '$transaction').mockImplementation(async (ops: any) => {
      createCalls += 1;
      await new Promise((r) => setTimeout(r, 25));
      storedMsg = {
        id: 'msg-idemp-1',
        conversationId: convId,
        senderId: alice.id,
        type: 'TEXT',
        content: 'Idempotent hello',
        metadata: null,
        isRead: false,
        readAt: null,
        clientTempId: 'temp-uuid-123',
        createdAt: new Date('2026-01-01T10:00:00.000Z'),
        sender: { id: alice.id, fullName: alice.fullName, avatarUrl: null },
      };
      // Consume promises if array
      if (Array.isArray(ops)) {
        return [storedMsg, mockConversation];
      }
      return [storedMsg];
    });
    vi.spyOn(prisma.message, 'create').mockImplementation((() => Promise.resolve(storedMsg)) as any);
    vi.spyOn(prisma.conversation, 'update').mockResolvedValue(mockConversation as any);

    const [res1, res2, res3] = await Promise.all([
      request(app)
        .post(`/api/conversations/${convId}/messages`)
        .set('Cookie', `${COOKIE_ACCESS_NAME}=${tokenAlice}`)
        .send({ content: 'Idempotent hello', clientTempId: 'temp-uuid-123' }),
      request(app)
        .post(`/api/conversations/${convId}/messages`)
        .set('Cookie', `${COOKIE_ACCESS_NAME}=${tokenAlice}`)
        .send({ content: 'Idempotent hello', clientTempId: 'temp-uuid-123' }),
      request(app)
        .post(`/api/conversations/${convId}/messages`)
        .set('Cookie', `${COOKIE_ACCESS_NAME}=${tokenAlice}`)
        .send({ content: 'Idempotent hello', clientTempId: 'temp-uuid-123' }),
    ]);

    expect(res1.status).toBe(201);
    expect(res2.status).toBe(201);
    expect(res3.status).toBe(201);
    expect(createCalls).toBe(1);
    expect(res1.body.data.id).toBe('msg-idemp-1');
    expect(res2.body.data.id).toBe('msg-idemp-1');
    expect(res3.body.data.id).toBe('msg-idemp-1');
  });

  it('orders messages deterministically and paginates with composite (createdAt, id) cursor', async () => {
    vi.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
    const sameTime = new Date('2026-01-01T12:00:00.000Z');
    const refMsg = { id: 'msg-b', createdAt: sameTime };
    const findFirstSpy = vi.spyOn(prisma.message, 'findFirst').mockResolvedValue(refMsg as any);
    const findManySpy = vi.spyOn(prisma.message, 'findMany').mockResolvedValue([
      {
        id: 'msg-a',
        conversationId: convId,
        senderId: alice.id,
        type: 'TEXT',
        content: 'Earlier tie-break',
        metadata: null,
        isRead: false,
        readAt: null,
        clientTempId: null,
        createdAt: sameTime,
        sender: { id: alice.id, fullName: alice.fullName, avatarUrl: null },
      },
    ] as any);

    const res = await request(app)
      .get(`/api/conversations/${convId}/messages?limit=20&before=msg-b`)
      .set('Cookie', `${COOKIE_ACCESS_NAME}=${tokenAlice}`);

    expect(res.status).toBe(200);
    expect(findFirstSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'msg-b', conversationId: convId },
      })
    );
    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        where: expect.objectContaining({
          conversationId: convId,
          OR: [
            { createdAt: { lt: sameTime } },
            { createdAt: sameTime, id: { lt: 'msg-b' } },
          ],
        }),
      })
    );
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].id).toBe('msg-a');
  });

  it('rejects unauthorized user and blocked user on messages & markAsRead', async () => {
    vi.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);

    const unauthRes = await request(app)
      .post(`/api/conversations/${convId}/messages`)
      .set('Cookie', `${COOKIE_ACCESS_NAME}=${tokenCharlie}`)
      .send({ content: 'Intrusion' });
    expect(unauthRes.status).toBe(403);

    vi.spyOn(prisma.userBlock, 'findFirst').mockResolvedValue({
      id: 'block-1',
      blockerId: bob.id,
      blockedId: alice.id,
    } as any);

    const blockedSend = await request(app)
      .post(`/api/conversations/${convId}/messages`)
      .set('Cookie', `${COOKIE_ACCESS_NAME}=${tokenAlice}`)
      .send({ content: 'Blocked hello' });
    expect(blockedSend.status).toBe(403);

    const blockedRead = await request(app)
      .post(`/api/conversations/${convId}/read`)
      .set('Cookie', `${COOKIE_ACCESS_NAME}=${tokenAlice}`);
    expect(blockedRead.status).toBe(403);
  });

  it('updates unread count on markAsRead', async () => {
    vi.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
    const updateManySpy = vi.spyOn(prisma.message, 'updateMany').mockResolvedValue({ count: 3 } as any);

    const res = await request(app)
      .post(`/api/conversations/${convId}/read`)
      .set('Cookie', `${COOKIE_ACCESS_NAME}=${tokenBob}`);

    expect(res.status).toBe(200);
    expect(res.body.data.markedCount).toBe(3);
    expect(updateManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { conversationId: convId, senderId: { not: bob.id }, isRead: false },
        data: expect.objectContaining({ isRead: true }),
      })
    );
  });

  describe('Socket.IO multi-tab presence, typing cleanup, and single delivery', () => {
    let server: http.Server;
    let port: number;
    const socketsToClose: ClientSocket[] = [];

    beforeEach(async () => {
      server = http.createServer(app);
      initSocketIO(server);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
      port = (server.address() as any).port;
    });

    afterEach(async () => {
      for (const s of socketsToClose) {
        s.disconnect();
      }
      socketsToClose.length = 0;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    });

    async function connectClient(token: string): Promise<ClientSocket> {
      const client = ioClient(`http://127.0.0.1:${port}`, {
        transports: ['websocket'],
        extraHeaders: { cookie: `${COOKIE_ACCESS_NAME}=${token}` },
      });
      socketsToClose.push(client);
      await new Promise<void>((resolve, reject) => {
        client.on('connect', () => resolve());
        client.on('connect_error', (err) => reject(err));
      });
      return client;
    }

    it('keeps user online across multiple tabs until last tab disconnects', async () => {
      const aliceTab1 = await connectClient(tokenAlice);
      const aliceTab2 = await connectClient(tokenAlice);

      expect(isUserOnline(alice.id)).toBe(true);

      aliceTab1.disconnect();
      await new Promise((r) => setTimeout(r, 80));
      expect(isUserOnline(alice.id)).toBe(true);

      aliceTab2.disconnect();
      await new Promise((r) => setTimeout(r, 80));
      expect(isUserOnline(alice.id)).toBe(false);
    });

    it('emits typing:stop when sender disconnects and delivers message:new once per socket', async () => {
      vi.spyOn(prisma.conversation, 'findUnique').mockResolvedValue(mockConversation as any);
      const persisted = {
        id: 'msg-sock-1',
        conversationId: convId,
        senderId: alice.id,
        type: 'TEXT',
        content: 'Socket single delivery',
        metadata: null,
        isRead: false,
        readAt: null,
        clientTempId: 'sock-tmp-1',
        createdAt: new Date(),
        sender: { id: alice.id, fullName: alice.fullName, avatarUrl: null },
      };
      vi.spyOn(prisma.message, 'findFirst').mockResolvedValue(null);
      vi.spyOn(prisma.message, 'create').mockResolvedValue(persisted as any);
      vi.spyOn(prisma.conversation, 'update').mockResolvedValue(mockConversation as any);
      vi.spyOn(prisma, '$transaction').mockResolvedValue([persisted, mockConversation] as any);

      const aliceSock = await connectClient(tokenAlice);
      const bobSock = await connectClient(tokenBob);

      await Promise.all([
        new Promise<void>((resolve) =>
          aliceSock.emit(SOCKET_EVENTS.ROOM_JOIN, convId, () => resolve())
        ),
        new Promise<void>((resolve) =>
          bobSock.emit(SOCKET_EVENTS.ROOM_JOIN, convId, () => resolve())
        ),
      ]);

      const bobTypingStops: any[] = [];
      bobSock.on(SOCKET_EVENTS.TYPING_STOP, (p) => bobTypingStops.push(p));

      await new Promise<void>((resolve) =>
        aliceSock.emit(SOCKET_EVENTS.TYPING_START, convId, () => resolve())
      );

      // Disconnect Alice without explicit typing:stop -> server should emit typing:stop
      aliceSock.disconnect();
      await new Promise((r) => setTimeout(r, 100));
      expect(bobTypingStops.some((e) => e.conversationId === convId && e.userId === alice.id)).toBe(true);

      // Reconnect Alice and send message -> Bob should receive message:new exactly once
      const aliceSock2 = await connectClient(tokenAlice);
      const bobMessages: any[] = [];
      bobSock.on(SOCKET_EVENTS.MESSAGE_NEW, (m) => bobMessages.push(m));

      await new Promise<void>((resolve) => {
        aliceSock2.emit(
          SOCKET_EVENTS.MESSAGE_SEND,
          { conversationId: convId, content: 'Socket single delivery', clientTempId: 'sock-tmp-1' },
          () => resolve()
        );
      });
      await new Promise((r) => setTimeout(r, 80));
      expect(bobMessages).toHaveLength(1);
      expect(bobMessages[0].id).toBe('msg-sock-1');
    });
  });
});
