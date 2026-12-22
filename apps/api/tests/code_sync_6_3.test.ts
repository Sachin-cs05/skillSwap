import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as Y from 'yjs';
import { prisma } from '../src/config/prisma.js';
import { codeSyncService } from '../src/services/codeSync.service.js';
import { restoreDocumentRevision } from '../src/services/codeWorkspace.service.js';

describe('Task 6.3 — Collaborative Code Editor Synchronization & Persistence', () => {
  const workspaceId = 'ws-63-1111';
  const documentId = 'doc-63-2222';
  const ownerId = 'owner-63';
  const editorId = 'editor-63';
  const viewerId = 'viewer-63';

  beforeEach(() => {
    vi.restoreAllMocks();
    codeSyncService.clearCache();
  });

  it('coalesces concurrent getOrCreateDoc calls so initial content is never duplicated', async () => {
    const findFirstSpy = vi.spyOn(prisma.codeDocument, 'findFirst').mockImplementation((async () => {
      await new Promise((r) => setTimeout(r, 30));
      return {
        id: documentId,
        workspaceId,
        content: 'const x = 1;',
        yjsState: null,
        language: 'typescript',
        version: 1,
      } as any;
    }) as any);

    const [doc1, doc2, doc3] = await Promise.all([
      codeSyncService.getOrCreateDoc(workspaceId, documentId),
      codeSyncService.getOrCreateDoc(workspaceId, documentId),
      codeSyncService.getOrCreateDoc(workspaceId, documentId),
    ]);

    expect(findFirstSpy).toHaveBeenCalledTimes(1);
    expect(doc1).toBe(doc2);
    expect(doc2).toBe(doc3);
    expect(doc1.getText('monaco').toString()).toBe('const x = 1;');
  });

  it('converges concurrent Yjs edits from two clients and rejects VIEWER edits', async () => {
    vi.spyOn(prisma.codeDocument, 'findFirst').mockResolvedValue({
      id: documentId,
      workspaceId,
      content: 'hello',
      yjsState: null,
      language: 'typescript',
      version: 1,
    } as any);

    const serverDoc = await codeSyncService.getOrCreateDoc(workspaceId, documentId);
    const initialState = Y.encodeStateAsUpdate(serverDoc);

    const clientA = new Y.Doc();
    const clientB = new Y.Doc();
    Y.applyUpdate(clientA, initialState);
    Y.applyUpdate(clientB, initialState);

    let updateA!: Uint8Array;
    let updateB!: Uint8Array;
    clientA.on('update', (u) => (updateA = u));
    clientB.on('update', (u) => (updateB = u));

    // Concurrent edits on both clients
    clientA.getText('monaco').insert(5, ' A');
    clientB.getText('monaco').insert(5, ' B');

    await codeSyncService.applyUpdate(ownerId, workspaceId, documentId, updateA, 'OWNER');
    await codeSyncService.applyUpdate(editorId, workspaceId, documentId, updateB, 'EDITOR');

    // Sync server state back to both clients
    const finalServerState = Y.encodeStateAsUpdate(serverDoc);
    Y.applyUpdate(clientA, finalServerState);
    Y.applyUpdate(clientB, finalServerState);

    expect(clientA.getText('monaco').toString()).toBe(serverDoc.getText('monaco').toString());
    expect(clientB.getText('monaco').toString()).toBe(serverDoc.getText('monaco').toString());
    expect(serverDoc.getText('monaco').toString()).toContain('A');
    expect(serverDoc.getText('monaco').toString()).toContain('B');

    // Viewer must be rejected
    const viewerDoc = new Y.Doc();
    Y.applyUpdate(viewerDoc, finalServerState);
    let viewerUpdate!: Uint8Array;
    viewerDoc.on('update', (u) => (viewerUpdate = u));
    viewerDoc.getText('monaco').insert(0, '// hacked\n');

    await expect(
      codeSyncService.applyUpdate(viewerId, workspaceId, documentId, viewerUpdate, 'VIEWER')
    ).rejects.toThrow(/Viewers cannot make edits/i);
  });

  it('retains dirty flag when a new edit arrives while DB flush is in-flight', async () => {
    vi.spyOn(prisma.codeDocument, 'findFirst').mockResolvedValue({
      id: documentId,
      workspaceId,
      content: 'v1',
      yjsState: null,
      language: 'typescript',
      version: 1,
    } as any);

    const doc = await codeSyncService.getOrCreateDoc(workspaceId, documentId);
    const client = new Y.Doc();
    Y.applyUpdate(client, Y.encodeStateAsUpdate(doc));

    let u1!: Uint8Array;
    client.on('update', (u) => (u1 = u));
    client.getText('monaco').insert(2, '-edit1');
    await codeSyncService.applyUpdate(ownerId, workspaceId, documentId, u1, 'OWNER');

    let resolveUpdate!: (v: any) => void;
    vi.spyOn(prisma.codeDocument, 'update').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        }) as any
    );

    const entry = (codeSyncService as any).activeDocs.get(`${workspaceId}:${documentId}`);
    const flushPromise = codeSyncService.flushDocToDb(entry, ownerId);

    // Simulate concurrent edit arriving WHILE prisma.codeDocument.update is awaiting
    client.getText('monaco').insert(8, '-edit2');
    await codeSyncService.applyUpdate(ownerId, workspaceId, documentId, u1, 'OWNER');

    resolveUpdate({ version: 2, language: 'typescript', updatedAt: new Date() });
    await flushPromise;

    // Because edit2 arrived during flush, entry.dirty MUST still be true!
    expect(entry.dirty).toBe(true);
    if (entry.saveTimer) clearTimeout(entry.saveTimer);
  });

  it('restores document revision into in-memory Y.Doc and persists yjsState', async () => {
    vi.spyOn(prisma.codeWorkspace, 'findUnique').mockResolvedValue({
      id: workspaceId,
      creatorId: ownerId,
      participants: [{ userId: ownerId, role: 'OWNER' }],
    } as any);
    vi.spyOn(prisma.codeDocument, 'findFirst').mockResolvedValue({
      id: documentId,
      workspaceId,
      content: 'broken code',
      yjsState: null,
      language: 'typescript',
      version: 3,
    } as any);
    vi.spyOn(prisma.documentRevision, 'findFirst').mockResolvedValue({
      id: 'rev-1',
      workspaceId,
      documentId,
      content: 'restored clean code',
      language: 'typescript',
      createdAt: new Date(),
    } as any);

    const updateSpy = vi.spyOn(prisma.codeDocument, 'update').mockResolvedValue({
      id: documentId,
      workspaceId,
      title: 'main.ts',
      language: 'typescript',
      content: 'restored clean code',
      version: 4,
      updatedAt: new Date(),
    } as any);
    vi.spyOn(prisma.documentRevision, 'create').mockResolvedValue({ id: 'rev-2' } as any);

    const doc = await codeSyncService.getOrCreateDoc(workspaceId, documentId);
    const restored = await restoreDocumentRevision(ownerId, workspaceId, documentId, 'rev-1');

    expect(doc.getText('monaco').toString()).toBe('restored clean code');
    expect(restored.version).toBe(4);
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          content: 'restored clean code',
          yjsState: expect.any(Buffer),
        }),
      })
    );
  });
});
