import * as Y from 'yjs';
import { prisma } from '../config/prisma.js';
import { logger } from '../utils/logger.js';
import { AppError } from '../middleware/errorHandler.js';
import { HTTP_STATUS } from '@skillswap/shared';
import type { WorkspaceRole } from '@skillswap/shared';

import { getSocketIO } from '../socket/index.js';
import { SOCKET_EVENTS } from '@skillswap/shared';

interface ActiveDocEntry {
  doc: Y.Doc;
  workspaceId: string;
  documentId: string;
  dirty: boolean;
  editSeq: number;
  retryCount: number;
  lastActivity: number;
  saveTimer?: NodeJS.Timeout;
}

const MAX_YJS_UPDATE_BYTES = 256 * 1024;
const MAX_DOCUMENT_CHARS = 500_000;
const MAX_ACTIVE_DOCS_CACHE = 100;
const IDLE_EVICT_MS = 30 * 60 * 1000;
const MAX_AUTOSAVE_RETRIES = 3;

class CodeSyncService {
  private activeDocs = new Map<string, ActiveDocEntry>();
  private initInFlight = new Map<string, Promise<Y.Doc>>();
  private readonly AUTOSAVE_DEBOUNCE_MS = 3000;

  private getCacheKey(workspaceId: string, documentId: string): string {
    return `${workspaceId}:${documentId}`;
  }

  public clearCache(): void {
    for (const entry of this.activeDocs.values()) {
      if (entry.saveTimer) {
        clearTimeout(entry.saveTimer);
        entry.saveTimer = undefined;
      }
    }
    this.activeDocs.clear();
  }

  public evictDocument(workspaceId: string, documentId: string): void {
    const key = this.getCacheKey(workspaceId, documentId);
    const entry = this.activeDocs.get(key);
    if (entry?.saveTimer) {
      clearTimeout(entry.saveTimer);
      entry.saveTimer = undefined;
    }
    this.activeDocs.delete(key);
  }

  public evictWorkspace(workspaceId: string): void {
    for (const [key, entry] of this.activeDocs.entries()) {
      if (entry.workspaceId === workspaceId || key.startsWith(`${workspaceId}:`)) {
        if (entry.saveTimer) {
          clearTimeout(entry.saveTimer);
          entry.saveTimer = undefined;
        }
        this.activeDocs.delete(key);
      }
    }
  }

  /**
   * Retrieves or initializes an active in-memory Y.Doc strictly scoped to workspaceId:documentId.
   */
  async getOrCreateDoc(workspaceId: string, documentId: string): Promise<Y.Doc> {
    if (!workspaceId || !documentId) {
      throw new AppError('Workspace ID and Document ID are required', HTTP_STATUS.BAD_REQUEST);
    }

    const cacheKey = this.getCacheKey(workspaceId, documentId);
    const existing = this.activeDocs.get(cacheKey);
    if (existing) {
      if (existing.workspaceId !== workspaceId || existing.documentId !== documentId) {
        throw new AppError('Code document does not belong to this workspace', HTTP_STATUS.FORBIDDEN);
      }
      existing.lastActivity = Date.now();
      return existing.doc;
    }

    const pendingInit = this.initInFlight.get(cacheKey);
    if (pendingInit) {
      return pendingInit;
    }

    const initPromise = this.initializeDoc(workspaceId, documentId, cacheKey);
    this.initInFlight.set(cacheKey, initPromise);
    try {
      return await initPromise;
    } finally {
      this.initInFlight.delete(cacheKey);
    }
  }

  private pruneIdleDocs(): void {
    if (this.activeDocs.size <= MAX_ACTIVE_DOCS_CACHE) return;
    const cutoff = Date.now() - IDLE_EVICT_MS;
    for (const [key, entry] of this.activeDocs.entries()) {
      if (!entry.dirty && entry.lastActivity < cutoff) {
        if (entry.saveTimer) clearTimeout(entry.saveTimer);
        this.activeDocs.delete(key);
      }
    }
  }

  private async initializeDoc(workspaceId: string, documentId: string, cacheKey: string): Promise<Y.Doc> {
    this.pruneIdleDocs();

    const docRecord = await prisma.codeDocument.findFirst({
      where: { id: documentId, workspaceId },
    });

    if (!docRecord || docRecord.workspaceId !== workspaceId) {
      throw new AppError('Code document not found in this workspace', HTTP_STATUS.NOT_FOUND);
    }

    const doc = new Y.Doc();

    // If we have saved binary Yjs state, apply it
    if (docRecord.yjsState && docRecord.yjsState.length > 0) {
      try {
        Y.applyUpdate(doc, new Uint8Array(docRecord.yjsState));
      } catch (err) {
        logger.error(`Failed to apply stored Yjs state for document ${documentId}:`, err);
        // Fallback to text content
        const yText = doc.getText('monaco');
        yText.delete(0, yText.length);
        yText.insert(0, docRecord.content || '');
      }
    } else {
      // Initialize with plain text content
      const yText = doc.getText('monaco');
      yText.insert(0, docRecord.content || '');
    }

    const entry: ActiveDocEntry = {
      doc,
      workspaceId,
      documentId,
      dirty: false,
      editSeq: 0,
      retryCount: 0,
      lastActivity: Date.now(),
    };

    this.activeDocs.set(cacheKey, entry);
    return doc;
  }

  /**
   * Applies an incremental Yjs update received from a connected client.
   * Enforces role checks and update bounds: VIEWERS cannot edit!
   */
  async applyUpdate(
    userId: string,
    workspaceId: string,
    documentId: string,
    update: Uint8Array,
    userRole: WorkspaceRole
  ): Promise<Uint8Array> {
    if (userRole !== 'OWNER' && userRole !== 'EDITOR') {
      throw new AppError('Unauthorized: Viewers cannot make edits to the code', HTTP_STATUS.FORBIDDEN);
    }

    if (!update || update.byteLength === 0 || update.byteLength > MAX_YJS_UPDATE_BYTES) {
      throw new AppError('Invalid Yjs update payload size', HTTP_STATUS.BAD_REQUEST);
    }

    const doc = await this.getOrCreateDoc(workspaceId, documentId);
    try {
      Y.applyUpdate(doc, update);
    } catch {
      throw new AppError('Malformed Yjs update payload', HTTP_STATUS.BAD_REQUEST);
    }

    if (doc.getText('monaco').length > MAX_DOCUMENT_CHARS) {
      throw new AppError(
        `Document exceeds maximum length (${MAX_DOCUMENT_CHARS} characters)`,
        HTTP_STATUS.BAD_REQUEST
      );
    }

    const cacheKey = this.getCacheKey(workspaceId, documentId);
    const entry = this.activeDocs.get(cacheKey);
    if (entry) {
      entry.dirty = true;
      entry.editSeq += 1;
      entry.retryCount = 0;
      entry.lastActivity = Date.now();
      this.scheduleAutosave(entry, userId);
    }

    return update;
  }

  /**
   * Schedules a debounced save of the document state to PostgreSQL.
   */
  private scheduleAutosave(entry: ActiveDocEntry, userId?: string, delayMs?: number): void {
    if (entry.saveTimer) {
      clearTimeout(entry.saveTimer);
    }

    entry.saveTimer = setTimeout(async () => {
      try {
        await this.flushDocToDb(entry, userId);
        entry.retryCount = 0;
      } catch (err) {
        logger.error(`Error during autosave for document ${entry.documentId}:`, err);
        if (entry.dirty && entry.retryCount < MAX_AUTOSAVE_RETRIES) {
          entry.retryCount += 1;
          this.scheduleAutosave(entry, userId, this.AUTOSAVE_DEBOUNCE_MS * entry.retryCount);
        }
      }
    }, delayMs ?? this.AUTOSAVE_DEBOUNCE_MS);
  }

  /**
   * Immediately persists current document text and Yjs binary state to DB.
   * Uses editSeq snapshot so concurrent edits arriving during DB write keep dirty=true.
   */
  async flushDocToDb(entry: ActiveDocEntry, authorId?: string, description?: string): Promise<void> {
    if (!entry.dirty && !description) return;

    const seqAtStart = entry.editSeq;
    const yText = entry.doc.getText('monaco');
    const content = yText.toString();
    const yjsState = Y.encodeStateAsUpdate(entry.doc);

    try {
      const updated = await prisma.codeDocument.update({
        where: { id: entry.documentId },
        data: {
          content,
          yjsState: Buffer.from(yjsState),
          version: { increment: 1 },
        },
        select: { version: true, language: true, updatedAt: true },
      });

      // If explicit description or major save, record revision snapshot
      if (description && authorId) {
        await prisma.documentRevision.create({
          data: {
            workspaceId: entry.workspaceId,
            documentId: entry.documentId,
            content,
            language: updated?.language || 'typescript',
            description,
            createdById: authorId,
          },
        });
      }

      if (entry.editSeq === seqAtStart) {
        entry.dirty = false;
      } else {
        // Newer edits arrived while flushing; keep dirty and schedule follow-up save
        entry.dirty = true;
        this.scheduleAutosave(entry, authorId);
      }

      try {
        const io = getSocketIO();
        if (io) {
          io.to(`code:${entry.workspaceId}:${entry.documentId}`).emit(SOCKET_EVENTS.CODE_SAVED, {
            workspaceId: entry.workspaceId,
            documentId: entry.documentId,
            version: updated.version,
            savedAt: updated.updatedAt.toISOString(),
          });
        }
      } catch {
        // Non-blocking broadcast
      }

      logger.info(`Persisted document ${entry.documentId} to PostgreSQL (size: ${content.length} chars)`);
    } catch (err) {
      logger.error(`Failed to flush document ${entry.documentId} to database:`, err);
      throw err;
    }
  }

  /**
   * Explicit save triggered by student ("Save Code" button).
   */
  async saveDocumentNow(
    userId: string,
    workspaceId: string,
    documentId: string,
    description?: string
  ): Promise<{ version: number; savedAt: string }> {
    const cacheKey = this.getCacheKey(workspaceId, documentId);
    const entry = this.activeDocs.get(cacheKey);
    if (entry) {
      await this.flushDocToDb(entry, userId, description || 'Manual save checkpoint');
      const updated = await prisma.codeDocument.findFirst({
        where: { id: documentId, workspaceId },
        select: { version: true, updatedAt: true },
      });
      return {
        version: updated?.version || 1,
        savedAt: (updated?.updatedAt || new Date()).toISOString(),
      };
    }

    // If not in memory, ensure DB record exists within workspaceId
    const docRecord = await prisma.codeDocument.findFirst({
      where: { id: documentId, workspaceId },
    });

    if (!docRecord) {
      throw new AppError('Code document not found in this workspace', HTTP_STATUS.NOT_FOUND);
    }

    const updated = await prisma.codeDocument.update({
      where: { id: documentId },
      data: {
        version: { increment: 1 },
      },
    });

    if (description) {
      await prisma.documentRevision.create({
        data: {
          workspaceId,
          documentId,
          content: docRecord.content,
          language: docRecord.language,
          description,
          createdById: userId,
        },
      });
    }

    return {
      version: updated.version,
      savedAt: updated.updatedAt.toISOString(),
    };
  }

  /**
   * Sets text directly (used when restoring a revision) and broadcasts Yjs delta to connected clients.
   * Returns encoded Yjs state for DB persistence.
   */
  setDocumentText(workspaceId: string, documentId: string, newText: string): Uint8Array | null {
    const cacheKey = this.getCacheKey(workspaceId, documentId);
    const entry = this.activeDocs.get(cacheKey);
    if (entry && entry.workspaceId === workspaceId) {
      let capturedUpdate: Uint8Array | null = null;
      const updateListener = (u: Uint8Array) => {
        capturedUpdate = u;
      };
      entry.doc.on('update', updateListener);
      try {
        const yText = entry.doc.getText('monaco');
        entry.doc.transact(() => {
          yText.delete(0, yText.length);
          yText.insert(0, newText);
        });
      } finally {
        entry.doc.off('update', updateListener);
      }
      entry.dirty = false;
      entry.editSeq += 1;

      if (capturedUpdate) {
        try {
          const io = getSocketIO();
          if (io) {
            io.to(`code:${workspaceId}:${documentId}`).emit(SOCKET_EVENTS.CODE_DOC_UPDATE, {
              workspaceId,
              documentId,
              update: Array.from(capturedUpdate),
            });
          }
        } catch {
          // Non-blocking broadcast
        }
      }
      return Y.encodeStateAsUpdate(entry.doc);
    }

    // Document not in memory: encode a fresh Y.Doc state for DB consistency
    const fresh = new Y.Doc();
    fresh.getText('monaco').insert(0, newText);
    return Y.encodeStateAsUpdate(fresh);
  }

  /**
   * Flushes all dirty documents before shutdown.
   */
  async flushAll(): Promise<void> {
    logger.info(`Flushing ${this.activeDocs.size} active collaborative documents to database...`);
    const promises = Array.from(this.activeDocs.values()).map((entry) => {
      if (entry.saveTimer) clearTimeout(entry.saveTimer);
      return this.flushDocToDb(entry);
    });
    await Promise.allSettled(promises);
    logger.info('All collaborative documents flushed.');
  }
}

export const codeSyncService = new CodeSyncService();
