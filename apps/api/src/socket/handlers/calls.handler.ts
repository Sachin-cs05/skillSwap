import type { Socket } from 'socket.io';
import { prisma } from '../../config/prisma.js';
import { logger } from '../../utils/logger.js';
import { socketRateLimiter } from '../../utils/socketRateLimit.js';
import { SOCKET_EVENTS } from '@skillswap/shared';
import {
  callIdPayloadSchema,
  callIcePayloadSchema,
  callInvitePayloadSchema,
  callSdpPayloadSchema,
} from '../../validations/realtime.validation.js';
import { ensureSocketVerifiedAndActive, isBlockedBetween } from '../auth.js';
import { sendToUser, type SocketAck } from '../state.js';

async function validateActiveCallPeer(
  callId: string,
  userId: string,
  receiverId: string
): Promise<boolean> {
  const session = await prisma.callSession.findUnique({ where: { id: callId } });
  const validPair =
    session &&
    ((session.callerId === userId && session.receiverId === receiverId) ||
      (session.receiverId === userId && session.callerId === receiverId));
  const activeCall =
    session && !['ENDED', 'REJECTED', 'MISSED', 'FAILED'].includes(session.status);

  if (!validPair || !activeCall) return false;
  if (await isBlockedBetween(userId, receiverId)) return false;
  return true;
}

export function registerCallsHandlers(socket: Socket, userId: string): void {
  socket.on(SOCKET_EVENTS.CALL_INVITE, async (payload: unknown, ack?: SocketAck) => {
    try {
      if (!socketRateLimiter.check(`${socket.id}:call_action`, 20, 10000)) {
        ack?.({ success: false, error: 'Too many call attempts. Please wait.' });
        return;
      }
      await ensureSocketVerifiedAndActive(socket);

      const parsed = callInvitePayloadSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ success: false, error: parsed.error.issues[0]?.message || 'Invalid call invitation' });
        return;
      }

      const { initiateCall } = await import('../../services/call.service.js');
      const session = await initiateCall(userId, parsed.data.receiverId, parsed.data.type || 'VIDEO');
      ack?.({ success: true, session });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to initiate call';
      logger.error('Error initiating call:', msg);
      ack?.({ success: false, error: msg });
    }
  });

  const handleCallStatusEvent = (
    event: string,
    targetStatus: 'ACCEPTED' | 'REJECTED' | 'ENDED',
    fallbackError: string
  ) => {
    socket.on(event, async (payload: unknown, ack?: SocketAck) => {
      try {
        if (!socketRateLimiter.check(`${socket.id}:call_action`, 20, 10000)) {
          ack?.({ success: false, error: 'Rate limit exceeded' });
          return;
        }
        await ensureSocketVerifiedAndActive(socket);

        const parsed = callIdPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          ack?.({ success: false, error: parsed.error.issues[0]?.message || 'Invalid call ID' });
          return;
        }

        const { updateCallStatus } = await import('../../services/call.service.js');
        const session = await updateCallStatus(userId, parsed.data.callId, targetStatus);
        ack?.({ success: true, session });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : fallbackError;
        logger.error(`Error in ${event}:`, msg);
        ack?.({ success: false, error: msg });
      }
    });
  };

  handleCallStatusEvent(SOCKET_EVENTS.CALL_ACCEPT, 'ACCEPTED', 'Failed to accept call');
  handleCallStatusEvent(SOCKET_EVENTS.CALL_REJECT, 'REJECTED', 'Failed to reject call');
  handleCallStatusEvent(SOCKET_EVENTS.CALL_END, 'ENDED', 'Failed to end call');

  socket.on(SOCKET_EVENTS.CALL_OFFER, async (payload: unknown, ack?: SocketAck) => {
    try {
      if (!socketRateLimiter.check(`${socket.id}:webrtc_sig`, 150, 10000)) {
        ack?.({ success: false, error: 'Rate limit exceeded for call signaling' });
        return;
      }
      await ensureSocketVerifiedAndActive(socket);

      const parsed = callSdpPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ success: false, error: parsed.error.issues[0]?.message || 'Invalid SDP offer payload' });
        return;
      }
      const { callId, receiverId, sdp } = parsed.data;
      if (!(await validateActiveCallPeer(callId, userId, receiverId))) {
        ack?.({ success: false, error: 'Unauthorized or inactive call signaling attempt' });
        return;
      }

      sendToUser(receiverId, SOCKET_EVENTS.CALL_OFFER, {
        callId,
        senderId: userId,
        receiverId,
        sdp,
      });
      ack?.({ success: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Signaling failed';
      logger.error('Error forwarding SDP offer:', err);
      ack?.({ success: false, error: msg });
    }
  });

  socket.on(SOCKET_EVENTS.CALL_ANSWER, async (payload: unknown, ack?: SocketAck) => {
    try {
      if (!socketRateLimiter.check(`${socket.id}:webrtc_sig`, 150, 10000)) {
        ack?.({ success: false, error: 'Rate limit exceeded for call signaling' });
        return;
      }
      await ensureSocketVerifiedAndActive(socket);

      const parsed = callSdpPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ success: false, error: parsed.error.issues[0]?.message || 'Invalid SDP answer payload' });
        return;
      }
      const { callId, receiverId, sdp } = parsed.data;
      if (!(await validateActiveCallPeer(callId, userId, receiverId))) {
        ack?.({ success: false, error: 'Unauthorized or inactive call signaling attempt' });
        return;
      }

      sendToUser(receiverId, SOCKET_EVENTS.CALL_ANSWER, {
        callId,
        senderId: userId,
        receiverId,
        sdp,
      });
      ack?.({ success: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Signaling failed';
      logger.error('Error forwarding SDP answer:', err);
      ack?.({ success: false, error: msg });
    }
  });

  socket.on(SOCKET_EVENTS.CALL_ICE_CANDIDATE, async (payload: unknown, ack?: SocketAck) => {
    try {
      if (!socketRateLimiter.check(`${socket.id}:webrtc_sig`, 150, 10000)) {
        ack?.({ success: false, error: 'Rate limit exceeded for call signaling' });
        return;
      }
      await ensureSocketVerifiedAndActive(socket);

      const parsed = callIcePayloadSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({
          success: false,
          error: parsed.error.issues[0]?.message || 'Invalid ICE candidate payload',
        });
        return;
      }
      const { callId, receiverId, candidate } = parsed.data;
      if (!(await validateActiveCallPeer(callId, userId, receiverId))) {
        ack?.({ success: false, error: 'Unauthorized or inactive call signaling attempt' });
        return;
      }

      sendToUser(receiverId, SOCKET_EVENTS.CALL_ICE_CANDIDATE, {
        callId,
        senderId: userId,
        receiverId,
        candidate,
      });
      ack?.({ success: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Signaling failed';
      logger.error('Error forwarding ICE candidate:', err);
      ack?.({ success: false, error: msg });
    }
  });
}
