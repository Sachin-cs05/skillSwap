import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import http from 'node:http';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateAccessToken } from '../src/utils/jwt.js';
import { initSocketIO } from '../src/socket/index.js';
import { COOKIE_ACCESS_NAME } from '../src/utils/cookies.js';
import { updateCallStatus } from '../src/services/call.service.js';
import { SOCKET_EVENTS } from '@skillswap/shared';

describe('Task 6.2 — 1:1 and Group Audio/Video Calling Reliability', () => {
  const makeUser = (id: string, name: string) => ({
    id,
    email: `${id}@college.edu`,
    fullName: name,
    isEmailVerified: true,
    avatarUrl: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    passwordHash: 'hashed',
  });

  const u1 = makeUser('u1-call-62', 'Student One');
  const u2 = makeUser('u2-call-62', 'Student Two');
  const u3 = makeUser('u3-call-62', 'Student Three');
  const u4 = makeUser('u4-call-62', 'Student Four');
  const u5 = makeUser('u5-call-62', 'Student Five');
  const outsider = makeUser('u6-outsider-62', 'Outsider');

  const tokens = {
    u1: generateAccessToken({ userId: u1.id, email: u1.email }),
    u2: generateAccessToken({ userId: u2.id, email: u2.email }),
    u3: generateAccessToken({ userId: u3.id, email: u3.email }),
    u4: generateAccessToken({ userId: u4.id, email: u4.email }),
    u5: generateAccessToken({ userId: u5.id, email: u5.email }),
    outsider: generateAccessToken({ userId: outsider.id, email: outsider.email }),
  };

  const roomId = '22222222-2222-4222-8222-222222222222';
  const mockRoom = {
    id: roomId,
    creatorId: u1.id,
    status: 'ACTIVE',
    isActive: true,
    participants: [
      { userId: u1.id, role: 'OWNER', leftAt: null },
      { userId: u2.id, role: 'EDITOR', leftAt: null },
      { userId: u3.id, role: 'EDITOR', leftAt: null },
      { userId: u4.id, role: 'VIEWER', leftAt: null },
      { userId: u5.id, role: 'VIEWER', leftAt: null },
    ],
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    (vi.spyOn(prisma.user, 'findUnique') as any).mockImplementation(async ({ where }: any) => {
      const map: Record<string, any> = {
        [u1.id]: u1,
        [u2.id]: u2,
        [u3.id]: u3,
        [u4.id]: u4,
        [u5.id]: u5,
        [outsider.id]: outsider,
      };
      return map[where?.id] || null;
    });
    vi.spyOn(prisma.userBlock, 'findFirst').mockResolvedValue(null);
    vi.spyOn(prisma.userBlock, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.studyRoom, 'findUnique').mockResolvedValue(mockRoom as any);
  });

  describe('Call status state machine', () => {
    it('rejects invalid transitions from terminal REJECTED/ENDED states and caller self-accept', async () => {
      vi.spyOn(prisma.callSession, 'findUnique').mockResolvedValueOnce({
        id: 'call-term-1',
        callerId: u1.id,
        receiverId: u2.id,
        type: 'VIDEO',
        status: 'REJECTED',
        startedAt: null,
        endedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
        caller: u1,
        receiver: u2,
      } as any);

      await expect(updateCallStatus(u2.id, 'call-term-1', 'ACCEPTED')).rejects.toThrow(
        /Invalid call status transition/i
      );

      vi.spyOn(prisma.callSession, 'findUnique').mockResolvedValueOnce({
        id: 'call-init-1',
        callerId: u1.id,
        receiverId: u2.id,
        type: 'VIDEO',
        status: 'INITIATED',
        startedAt: null,
        endedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        caller: u1,
        receiver: u2,
      } as any);

      await expect(updateCallStatus(u1.id, 'call-init-1', 'ACCEPTED')).rejects.toThrow(
        /Only the call recipient/i
      );
    });
  });

  describe('Socket.IO 1:1 signaling and Study Room group media mesh', () => {
    let server: http.Server;
    let port: number;
    const clients: ClientSocket[] = [];

    beforeEach(async () => {
      server = http.createServer(app);
      initSocketIO(server);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
      port = (server.address() as any).port;
    });

    afterEach(async () => {
      for (const c of clients) c.disconnect();
      clients.length = 0;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    });

    async function connect(token: string): Promise<ClientSocket> {
      const c = ioClient(`http://127.0.0.1:${port}`, {
        transports: ['websocket'],
        extraHeaders: { cookie: `${COOKIE_ACCESS_NAME}=${token}` },
      });
      clients.push(c);
      await new Promise<void>((resolve, reject) => {
        c.on('connect', () => resolve());
        c.on('connect_error', (err) => reject(err));
      });
      return c;
    }

    it('enforces call participant & active-call checks on 1:1 SDP/ICE signaling', async () => {
      vi.spyOn(prisma.callSession, 'findUnique').mockResolvedValue({
        id: 'call-live-1',
        callerId: u1.id,
        receiverId: u2.id,
        status: 'ACCEPTED',
      } as any);

      const s1 = await connect(tokens.u1);
      const s2 = await connect(tokens.u2);
      const sOut = await connect(tokens.outsider);

      const receivedOffers: any[] = [];
      s2.on(SOCKET_EVENTS.CALL_OFFER, (p) => receivedOffers.push(p));

      const okAck = await new Promise<any>((resolve) => {
        s1.emit(
          SOCKET_EVENTS.CALL_OFFER,
          { callId: 'call-live-1', senderId: u1.id, receiverId: u2.id, sdp: { type: 'offer', sdp: 'v=0' } },
          resolve
        );
      });
      expect(okAck.success).toBe(true);
      await new Promise((r) => setTimeout(r, 60));
      expect(receivedOffers).toHaveLength(1);

      const unauthAck = await new Promise<any>((resolve) => {
        sOut.emit(
          SOCKET_EVENTS.CALL_OFFER,
          { callId: 'call-live-1', senderId: outsider.id, receiverId: u2.id, sdp: { type: 'offer', sdp: 'v=0' } },
          resolve
        );
      });
      expect(unauthAck.success).toBe(false);
    });

    it('supports group media join/leave, enforces max 4 participants, and cleans up on disconnect', async () => {
      const s1 = await connect(tokens.u1);
      const s2 = await connect(tokens.u2);
      const s3 = await connect(tokens.u3);
      const s4 = await connect(tokens.u4);
      const s5 = await connect(tokens.u5);

      const joinMedia = (sock: ClientSocket) =>
        new Promise<any>((resolve) =>
          sock.emit(SOCKET_EVENTS.STUDY_ROOM_MEDIA_JOIN, { roomId, audioEnabled: true, videoEnabled: false }, resolve)
        );

      const r1 = await joinMedia(s1);
      const r2 = await joinMedia(s2);
      const r3 = await joinMedia(s3);
      const r4 = await joinMedia(s4);
      expect(r1.success).toBe(true);
      expect(r2.success).toBe(true);
      expect(r3.success).toBe(true);
      expect(r3.participants).toHaveLength(3);
      expect(r4.success).toBe(true);
      expect(r4.participants).toHaveLength(4);

      // 5th participant must be rejected by server-side limit
      const r5 = await joinMedia(s5);
      expect(r5.success).toBe(false);
      expect(r5.error).toMatch(/maximum 4/i);

      // Disconnect s4 -> frees slot so s5 can join
      s4.disconnect();
      await new Promise((r) => setTimeout(r, 80));

      const r5After = await joinMedia(s5);
      expect(r5After.success).toBe(true);
      expect(r5After.participants).toHaveLength(4);
      expect(r5After.participants.some((p: any) => p.userId === u4.id)).toBe(false);
      expect(r5After.participants.some((p: any) => p.userId === u5.id)).toBe(true);
    });

    it('forwards room WebRTC signals between members and rejects outsider signaling', async () => {
      const s1 = await connect(tokens.u1);
      const s2 = await connect(tokens.u2);
      const sOut = await connect(tokens.outsider);

      const s2Signals: any[] = [];
      s2.on(SOCKET_EVENTS.STUDY_ROOM_SIGNAL, (p) => s2Signals.push(p));

      const okAck = await new Promise<any>((resolve) => {
        s1.emit(
          SOCKET_EVENTS.STUDY_ROOM_SIGNAL,
          { roomId, targetUserId: u2.id, signal: { type: 'offer', sdp: { type: 'offer', sdp: 'v=0' } } },
          resolve
        );
      });
      expect(okAck.success).toBe(true);
      await new Promise((r) => setTimeout(r, 60));
      expect(s2Signals).toHaveLength(1);
      expect(s2Signals[0].senderId).toBe(u1.id);

      const badAck = await new Promise<any>((resolve) => {
        sOut.emit(
          SOCKET_EVENTS.STUDY_ROOM_SIGNAL,
          { roomId, targetUserId: u2.id, signal: { type: 'offer', sdp: { type: 'offer', sdp: 'v=0' } } },
          resolve
        );
      });
      expect(badAck.success).toBe(false);
    });
  });
});
