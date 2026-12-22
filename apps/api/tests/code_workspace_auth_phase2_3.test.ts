import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { createServer, type Server as HttpServer } from 'node:http';
import request from 'supertest';
import * as Y from 'yjs';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { SOCKET_EVENTS } from '@skillswap/shared';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateAccessToken } from '../src/utils/jwt.js';
import { initSocketIO } from '../src/socket/index.js';
import { codeSyncService } from '../src/services/codeSync.service.js';

describe('Phase 2 Task 2.3: Collaborative Code Workspace Authorization', () => {
  const owner = {
    id: 'cw-owner-1',
    email: 'cw-owner@example.com',
    fullName: 'Workspace Owner',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const editor = {
    id: 'cw-editor-1',
    email: 'cw-editor@example.com',
    fullName: 'Workspace Editor',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const viewer = {
    id: 'cw-viewer-1',
    email: 'cw-viewer@example.com',
    fullName: 'Workspace Viewer',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const outsider = {
    id: 'cw-outsider-1',
    email: 'cw-outsider@example.com',
    fullName: 'Workspace Outsider',
    isEmailVerified: true,
    avatarUrl: null,
  };

  const tokens = {
    owner: generateAccessToken({ userId: owner.id, email: owner.email }),
    editor: generateAccessToken({ userId: editor.id, email: editor.email }),
    viewer: generateAccessToken({ userId: viewer.id, email: viewer.email }),
    outsider: generateAccessToken({ userId: outsider.id, email: outsider.email }),
  };

  const wsAId = 'ws-auth-a';
  const wsBId = 'ws-auth-b';
  const docA1Id = 'doc-auth-a1';
  const docA2Id = 'doc-auth-a2';
  const docB1Id = 'doc-auth-b1';

  let editorIsMemberOfA = true;

  function makeWsA() {
    const participants: any[] = [
      { id: 'p-own', workspaceId: wsAId, userId: owner.id, role: 'OWNER', joinedAt: new Date(), user: owner },
      { id: 'p-vw', workspaceId: wsAId, userId: viewer.id, role: 'VIEWER', joinedAt: new Date(), user: viewer },
    ];
    if (editorIsMemberOfA) {
      participants.push({
        id: 'p-ed',
        workspaceId: wsAId,
        userId: editor.id,
        role: 'EDITOR',
        joinedAt: new Date(),
        user: editor,
      });
    }
    return {
      id: wsAId,
      title: 'Workspace A',
      description: 'Primary algorithms repo',
      sessionId: null,
      creatorId: owner.id,
      createdAt: new Date(),
      updatedAt: new Date(),
      creator: owner,
      participants,
      documents: [
        {
          id: docA1Id,
          workspaceId: wsAId,
          title: 'main.ts',
          language: 'typescript',
          content: 'const initial = 1;',
          version: 1,
          yjsState: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: docA2Id,
          workspaceId: wsAId,
          title: 'utils.ts',
          language: 'typescript',
          content: 'export const ok = true;',
          version: 1,
          yjsState: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    };
  }

  function makeWsB() {
    return {
      id: wsBId,
      title: 'Workspace B (Private)',
      description: 'Outsider secret workspace',
      sessionId: null,
      creatorId: outsider.id,
      createdAt: new Date(),
      updatedAt: new Date(),
      creator: outsider,
      participants: [
        { id: 'p-b-own', workspaceId: wsBId, userId: outsider.id, role: 'OWNER', joinedAt: new Date(), user: outsider },
      ],
      documents: [
        {
          id: docB1Id,
          workspaceId: wsBId,
          title: 'secret.ts',
          language: 'typescript',
          content: 'const secretKey = "private";',
          version: 1,
          yjsState: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    };
  }

  let httpServer: HttpServer;
  let serverUrl: string;
  const openSockets: ClientSocket[] = [];
  let docUpdateSpy: ReturnType<typeof vi.spyOn>;

  async function connectSocket(token: string): Promise<ClientSocket> {
    const client = ioClient(serverUrl, {
      auth: { token },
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
    codeSyncService.clearCache();
    editorIsMemberOfA = true;

    const users = [owner, editor, viewer, outsider];
    (vi.spyOn(prisma.user, 'findUnique') as any).mockImplementation(async ({ where }: any) => {
      return (users.find((u) => u.id === where.id) as any) || null;
    });

    (vi.spyOn(prisma.userBlock, 'findFirst') as any).mockResolvedValue(null);

    (vi.spyOn(prisma.codeWorkspace, 'findUnique') as any).mockImplementation(async ({ where }: any) => {
      if (where.id === wsAId) return makeWsA();
      if (where.id === wsBId) return makeWsB();
      return null;
    });

    (vi.spyOn(prisma.codeDocument, 'findFirst') as any).mockImplementation(async ({ where }: any) => {
      const wsA = makeWsA();
      const wsB = makeWsB();
      const allDocs = [...wsA.documents, ...wsB.documents];
      return (
        allDocs.find((d) => {
          if (where.id && d.id !== where.id) return false;
          if (where.workspaceId && d.workspaceId !== where.workspaceId) return false;
          return true;
        }) || null
      );
    });

    (vi.spyOn(prisma.codeDocument, 'findUnique') as any).mockImplementation(async ({ where }: any) => {
      const allDocs = [...makeWsA().documents, ...makeWsB().documents];
      return allDocs.find((d) => d.id === where.id) || null;
    });

    docUpdateSpy = (vi.spyOn(prisma.codeDocument, 'update') as any).mockResolvedValue({
      id: docA1Id,
      workspaceId: wsAId,
      version: 2,
      updatedAt: new Date(),
    });
    (vi.spyOn(prisma.documentRevision, 'create') as any).mockResolvedValue({ id: 'rev-new' });
    (vi.spyOn(prisma.documentRevision, 'findMany') as any).mockResolvedValue([]);
    (vi.spyOn(prisma.documentRevision, 'findFirst') as any).mockResolvedValue(null);
  });

  describe('Workspace & Document Isolation (REST + Cache)', () => {
    it('composite cache key blocks accessing cached doc from a different workspaceId', async () => {
      // Cache docA1Id under wsAId
      const docA = await codeSyncService.getOrCreateDoc(wsAId, docA1Id);
      expect(docA.getText('monaco').toString()).toBe('const initial = 1;');

      // Attacker/bug tries to open docA1Id under wsBId: must NOT hit wsAId:docA1Id cache
      await expect(codeSyncService.getOrCreateDoc(wsBId, docA1Id)).rejects.toThrow(
        'not found in this workspace'
      );

      // Trying to apply update to docA1Id under wsBId must reject and leave docA intact
      const yTmp = new Y.Doc();
      yTmp.getText('monaco').insert(0, 'malicious');
      const update = Y.encodeStateAsUpdate(yTmp);

      await expect(
        codeSyncService.applyUpdate(outsider.id, wsBId, docA1Id, update, 'OWNER')
      ).rejects.toThrow('not found in this workspace');
      expect(docA.getText('monaco').toString()).toBe('const initial = 1;');
    });

    it('rejects cross-workspace document access on save, update, delete, revisions, and restore', async () => {
      const deleteSpy = vi.spyOn(prisma.codeDocument, 'delete').mockResolvedValue({} as any);

      // Owner of wsA tries to act on docB1Id (which belongs to wsBId) via wsA URL
      const saveCross = await request(app)
        .post(`/api/code-workspaces/${wsAId}/documents/${docB1Id}/save`)
        .set('Cookie', [`skillswap_access_token=${tokens.owner}`])
        .send({ description: 'Cross workspace save' });
      expect(saveCross.status).toBe(404);

      const patchCross = await request(app)
        .patch(`/api/code-workspaces/${wsAId}/documents/${docB1Id}`)
        .set('Cookie', [`skillswap_access_token=${tokens.owner}`])
        .send({ title: 'hacked.ts' });
      expect(patchCross.status).toBe(404);

      const delCross = await request(app)
        .delete(`/api/code-workspaces/${wsAId}/documents/${docB1Id}`)
        .set('Cookie', [`skillswap_access_token=${tokens.owner}`]);
      expect(delCross.status).toBe(404);

      const revListCross = await request(app)
        .get(`/api/code-workspaces/${wsAId}/documents/${docB1Id}/revisions`)
        .set('Cookie', [`skillswap_access_token=${tokens.owner}`]);
      expect(revListCross.status).toBe(404);

      const restoreCross = await request(app)
        .post(`/api/code-workspaces/${wsAId}/documents/${docB1Id}/revisions/rev-1/restore`)
        .set('Cookie', [`skillswap_access_token=${tokens.owner}`]);
      expect(restoreCross.status).toBe(404);

      expect(docUpdateSpy).not.toHaveBeenCalled();
      expect(deleteSpy).not.toHaveBeenCalled();
    });

    it('enforces OWNER, EDITOR, VIEWER, and non-member permissions across REST APIs', async () => {
      // Non-member cannot access workspace
      const outsiderGet = await request(app)
        .get(`/api/code-workspaces/${wsAId}`)
        .set('Cookie', [`skillswap_access_token=${tokens.outsider}`]);
      expect(outsiderGet.status).toBe(403);

      // Viewer can view workspace & revisions, but cannot save/edit/delete/restore
      const viewerGet = await request(app)
        .get(`/api/code-workspaces/${wsAId}`)
        .set('Cookie', [`skillswap_access_token=${tokens.viewer}`]);
      expect(viewerGet.status).toBe(200);

      const viewerRevs = await request(app)
        .get(`/api/code-workspaces/${wsAId}/documents/${docA1Id}/revisions`)
        .set('Cookie', [`skillswap_access_token=${tokens.viewer}`]);
      expect(viewerRevs.status).toBe(200);

      const viewerSave = await request(app)
        .post(`/api/code-workspaces/${wsAId}/documents/${docA1Id}/save`)
        .set('Cookie', [`skillswap_access_token=${tokens.viewer}`])
        .send({ description: 'Viewer checkpoint' });
      expect(viewerSave.status).toBe(403);

      const viewerPatch = await request(app)
        .patch(`/api/code-workspaces/${wsAId}/documents/${docA1Id}`)
        .set('Cookie', [`skillswap_access_token=${tokens.viewer}`])
        .send({ title: 'pwned.ts' });
      expect(viewerPatch.status).toBe(403);

      const viewerDel = await request(app)
        .delete(`/api/code-workspaces/${wsAId}/documents/${docA2Id}`)
        .set('Cookie', [`skillswap_access_token=${tokens.viewer}`]);
      expect(viewerDel.status).toBe(403);

      const viewerRestore = await request(app)
        .post(`/api/code-workspaces/${wsAId}/documents/${docA1Id}/revisions/rev-1/restore`)
        .set('Cookie', [`skillswap_access_token=${tokens.viewer}`]);
      expect(viewerRestore.status).toBe(403);

      // Editor cannot perform owner-only participant management or delete workspace
      const editorAdd = await request(app)
        .post(`/api/code-workspaces/${wsAId}/participants`)
        .set('Cookie', [`skillswap_access_token=${tokens.editor}`])
        .send({ userId: outsider.id, role: 'EDITOR' });
      expect(editorAdd.status).toBe(403);

      const editorDelWs = await request(app)
        .delete(`/api/code-workspaces/${wsAId}`)
        .set('Cookie', [`skillswap_access_token=${tokens.editor}`]);
      expect(editorDelWs.status).toBe(403);

      expect(docUpdateSpy).not.toHaveBeenCalled();

      // Editor CAN save document
      const editorSave = await request(app)
        .post(`/api/code-workspaces/${wsAId}/documents/${docA1Id}/save`)
        .set('Cookie', [`skillswap_access_token=${tokens.editor}`])
        .send({ description: 'Legit save' });
      expect(editorSave.status).toBe(200);
    });
  });

  describe('Socket.IO Yjs Updates, Awareness & Revoked Collaborator Isolation', () => {
    it('blocks non-member, viewer edits, invalid awareness, malformed updates, and removed collaborators', async () => {
      const serverDoc = await codeSyncService.getOrCreateDoc(wsAId, docA1Id);
      const clientDoc = new Y.Doc();
      Y.applyUpdate(clientDoc, Y.encodeStateAsUpdate(serverDoc));
      let validUpdateBytes: number[] = [];
      clientDoc.on('update', (u) => {
        validUpdateBytes = Array.from(u);
      });
      clientDoc.getText('monaco').insert(0, '// injected ');

      // 1. Non-member rejected on CODE_JOIN, CODE_DOC_UPDATE, CODE_AWARENESS_UPDATE, CODE_SAVE
      const outsiderClient = await connectSocket(tokens.outsider);
      expect(
        (await emitAck(outsiderClient, SOCKET_EVENTS.CODE_JOIN, { workspaceId: wsAId, documentId: docA1Id })).success
      ).toBe(false);
      expect(
        (
          await emitAck(outsiderClient, SOCKET_EVENTS.CODE_DOC_UPDATE, {
            workspaceId: wsAId,
            documentId: docA1Id,
            update: validUpdateBytes,
          })
        ).success
      ).toBe(false);
      expect(
        (
          await emitAck(outsiderClient, SOCKET_EVENTS.CODE_AWARENESS_UPDATE, {
            workspaceId: wsAId,
            documentId: docA1Id,
            update: [1, 2, 3],
          })
        ).success
      ).toBe(false);
      expect(
        (await emitAck(outsiderClient, SOCKET_EVENTS.CODE_SAVE, { workspaceId: wsAId, documentId: docA1Id })).success
      ).toBe(false);
      expect(serverDoc.getText('monaco').toString()).toBe('const initial = 1;');

      // 2. Viewer rejected on CODE_DOC_UPDATE & CODE_SAVE
      const viewerClient = await connectSocket(tokens.viewer);
      const viewerJoin = await emitAck(viewerClient, SOCKET_EVENTS.CODE_JOIN, {
        workspaceId: wsAId,
        documentId: docA1Id,
      });
      expect(viewerJoin.success).toBe(true);
      expect(viewerJoin.role).toBe('VIEWER');

      const viewerEdit = await emitAck(viewerClient, SOCKET_EVENTS.CODE_DOC_UPDATE, {
        workspaceId: wsAId,
        documentId: docA1Id,
        update: validUpdateBytes,
      });
      expect(viewerEdit.success).toBe(false);

      const viewerSave = await emitAck(viewerClient, SOCKET_EVENTS.CODE_SAVE, {
        workspaceId: wsAId,
        documentId: docA1Id,
      });
      expect(viewerSave.success).toBe(false);
      expect(serverDoc.getText('monaco').toString()).toBe('const initial = 1;');

      // 3. Editor cannot join/edit cross-workspace docB1Id inside wsAId, nor send malformed/oversized Yjs payload
      const editorClient = await connectSocket(tokens.editor);
      expect(
        (await emitAck(editorClient, SOCKET_EVENTS.CODE_JOIN, { workspaceId: wsAId, documentId: docB1Id })).success
      ).toBe(false);

      const malformedUpdate = await emitAck(editorClient, SOCKET_EVENTS.CODE_DOC_UPDATE, {
        workspaceId: wsAId,
        documentId: docA1Id,
        update: [255, 255, 255, 999], // invalid byte value > 255
      });
      expect(malformedUpdate.success).toBe(false);

      // 4. Legitimate editor edit succeeds, then editor is removed -> immediately rejected on next update & save
      const goodEdit = await emitAck(editorClient, SOCKET_EVENTS.CODE_DOC_UPDATE, {
        workspaceId: wsAId,
        documentId: docA1Id,
        update: validUpdateBytes,
      });
      expect(goodEdit.success).toBe(true);
      expect(serverDoc.getText('monaco').toString()).toContain('// injected ');

      // Simulate participant removal
      editorIsMemberOfA = false;
      const postRemovalEdit = await emitAck(editorClient, SOCKET_EVENTS.CODE_DOC_UPDATE, {
        workspaceId: wsAId,
        documentId: docA1Id,
        update: validUpdateBytes,
      });
      expect(postRemovalEdit.success).toBe(false);

      const postRemovalSave = await emitAck(editorClient, SOCKET_EVENTS.CODE_SAVE, {
        workspaceId: wsAId,
        documentId: docA1Id,
      });
      expect(postRemovalSave.success).toBe(false);
    });
  });
});
