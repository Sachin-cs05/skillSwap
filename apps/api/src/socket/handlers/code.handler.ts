import type { Server as SocketIOServer, Socket } from 'socket.io';
import { logger } from '../../utils/logger.js';
import { socketRateLimiter } from '../../utils/socketRateLimit.js';
import { SOCKET_EVENTS } from '@skillswap/shared';
import { authorizeCodeWorkspaceAccess } from '../../services/codeWorkspaceAuth.service.js';
import {
  codeAwarenessPayloadSchema,
  codeDocUpdatePayloadSchema,
  codeJoinPayloadSchema,
  codeSavePayloadSchema,
} from '../../validations/codeWorkspace.validation.js';
import type { SocketAck } from '../state.js';

export function registerCodeHandlers(io: SocketIOServer, socket: Socket, userId: string): void {
  socket.on(SOCKET_EVENTS.CODE_JOIN, async (data: unknown, ack?: SocketAck) => {
    try {
      const parsed = codeJoinPayloadSchema.safeParse(data);
      if (!parsed.success) {
        ack?.({
          success: false,
          error: parsed.error.issues[0]?.message || 'Workspace ID and Document ID required',
        });
        return;
      }

      const { workspaceId, documentId } = parsed.data;
      const { role, document: docRecord } = await authorizeCodeWorkspaceAccess(
        userId,
        workspaceId,
        'JOIN_SOCKET',
        { requireVerifiedEmail: true, documentId }
      );

      const room = `code:${workspaceId}:${documentId}`;
      socket.join(room);

      const { codeSyncService } = await import('../../services/codeSync.service.js');
      const Y = await import('yjs');
      const doc = await codeSyncService.getOrCreateDoc(workspaceId, documentId);

      const yText = doc.getText('monaco');
      const stateUpdate = Y.encodeStateAsUpdate(doc);

      socket.emit(SOCKET_EVENTS.CODE_SYNC_INIT, {
        workspaceId,
        documentId,
        state: Array.from(stateUpdate),
        content: yText.toString(),
        language: docRecord?.language || 'typescript',
        version: docRecord?.version || 1,
        role,
      });

      ack?.({ success: true, role });
      logger.info(`User ${userId} joined code room ${room} with role ${role}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to join workspace';
      logger.error('Error handling code:workspace-join:', err);
      ack?.({ success: false, error: msg });
    }
  });

  socket.on(SOCKET_EVENTS.CODE_DOC_UPDATE, async (payload: Record<string, unknown>, ack?: SocketAck) => {
    try {
      if (!socketRateLimiter.check(`${socket.id}:code_update`, 300, 10000)) {
        const msg = 'Rate limit exceeded for code updates';
        socket.emit(SOCKET_EVENTS.CODE_ERROR, {
          workspaceId: payload?.workspaceId,
          documentId: payload?.documentId,
          message: msg,
        });
        ack?.({ success: false, error: msg });
        return;
      }

      const parsed = codeDocUpdatePayloadSchema.safeParse(payload);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message || 'Invalid code update payload';
        socket.emit(SOCKET_EVENTS.CODE_ERROR, {
          workspaceId: payload?.workspaceId,
          documentId: payload?.documentId,
          message: msg,
        });
        ack?.({ success: false, error: msg });
        return;
      }

      const { workspaceId, documentId, update } = parsed.data;
      const { role } = await authorizeCodeWorkspaceAccess(userId, workspaceId, 'EDIT_DOCUMENT', {
        requireVerifiedEmail: true,
        documentId,
      });

      const { codeSyncService } = await import('../../services/codeSync.service.js');
      const updateBytes = new Uint8Array(update);
      await codeSyncService.applyUpdate(userId, workspaceId, documentId, updateBytes, role);

      const room = `code:${workspaceId}:${documentId}`;
      socket.to(room).emit(SOCKET_EVENTS.CODE_DOC_UPDATE, {
        workspaceId,
        documentId,
        update,
      });
      ack?.({ success: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to apply code update';
      logger.error('Error handling code:doc-update:', err);
      socket.emit(SOCKET_EVENTS.CODE_ERROR, {
        workspaceId: payload?.workspaceId,
        documentId: payload?.documentId,
        message: msg,
      });
      ack?.({ success: false, error: msg });
    }
  });

  socket.on(SOCKET_EVENTS.CODE_AWARENESS_UPDATE, async (payload: unknown, ack?: SocketAck) => {
    try {
      if (!socketRateLimiter.check(`${socket.id}:code_awareness`, 250, 10000)) {
        return;
      }

      const parsed = codeAwarenessPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({
          success: false,
          error: parsed.error.issues[0]?.message || 'Invalid awareness payload',
        });
        return;
      }

      const { workspaceId, documentId, update } = parsed.data;
      await authorizeCodeWorkspaceAccess(userId, workspaceId, 'AWARENESS_UPDATE', {
        requireVerifiedEmail: true,
        documentId,
      });

      const room = `code:${workspaceId}:${documentId}`;
      socket.to(room).emit(SOCKET_EVENTS.CODE_AWARENESS_UPDATE, {
        workspaceId,
        documentId,
        update,
      });
      ack?.({ success: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unauthorized awareness update';
      ack?.({ success: false, error: msg });
    }
  });

  socket.on(SOCKET_EVENTS.CODE_SAVE, async (payload: unknown, ack?: SocketAck) => {
    try {
      const parsed = codeSavePayloadSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({
          success: false,
          error: parsed.error.issues[0]?.message || 'Workspace ID and Document ID required',
        });
        return;
      }

      const { workspaceId, documentId, description } = parsed.data;
      await authorizeCodeWorkspaceAccess(userId, workspaceId, 'SAVE_DOCUMENT', {
        requireVerifiedEmail: true,
        documentId,
      });

      const { codeSyncService } = await import('../../services/codeSync.service.js');
      const result = await codeSyncService.saveDocumentNow(userId, workspaceId, documentId, description);

      const room = `code:${workspaceId}:${documentId}`;
      io.to(room).emit(SOCKET_EVENTS.CODE_SAVED, {
        documentId,
        version: result.version,
        savedAt: result.savedAt,
      });

      ack?.({ success: true, version: result.version, savedAt: result.savedAt });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save code';
      logger.error('Error handling code:save:', err);
      ack?.({ success: false, error: msg });
    }
  });

  socket.on(SOCKET_EVENTS.CODE_LEAVE, (data: { workspaceId?: string; documentId?: string }) => {
    if (data?.workspaceId && data?.documentId) {
      const room = `code:${data.workspaceId}:${data.documentId}`;
      socket.leave(room);
      logger.info(`User ${userId} left code room ${room}`);
    }
  });
}
