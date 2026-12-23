import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { Readable } from 'node:stream';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  HeadObjectCommand,
  ListObjectVersionsCommand,
} from '@aws-sdk/client-s3';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { validateEnvConfig, env } from '../src/config/env.js';
import { generateAccessToken } from '../src/utils/jwt.js';
import { B2StorageProvider } from '../src/services/storage/b2.provider.js';
import { R2StorageProvider } from '../src/services/storage/r2.provider.js';
import { LocalStorageProvider } from '../src/services/storage/local.provider.js';
import { storageService } from '../src/services/storage.service.js';
import { storageReconciliation } from '../src/services/storage/reconciliation.service.js';

describe('Task 4.4 — Backblaze B2 Storage Provider & Security Regression', () => {
  const validB2Config = {
    endpoint: 'https://s3.us-east-005.backblazeb2.com',
    region: 'us-east-005',
    bucketName: 'skillSwap-storage-test',
    accessKeyId: '005testkeyid0000000001',
    secretAccessKey: 'K005testsecretkey000000000000001',
  };

  afterEach(() => {
    storageService.resetProvider();
    vi.restoreAllMocks();
  });

  describe('1. Environment validation & provider initialization', () => {
    const baseProdEnv = {
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/skillswap',
      JWT_ACCESS_SECRET: 'a'.repeat(40),
      JWT_REFRESH_SECRET: 'b'.repeat(40),
      COOKIE_SECRET: 'c'.repeat(40),
      WEB_ORIGIN: 'https://skillswap.example.com',
      APP_BASE_URL: 'https://skillswap.example.com',
    };

    it('accepts valid STORAGE_PROVIDER=b2 configuration', () => {
      const result = validateEnvConfig({
        ...baseProdEnv,
        STORAGE_PROVIDER: 'b2',
        B2_ENDPOINT: validB2Config.endpoint,
        B2_REGION: validB2Config.region,
        B2_BUCKET_NAME: validB2Config.bucketName,
        B2_ACCESS_KEY_ID: validB2Config.accessKeyId,
        B2_SECRET_ACCESS_KEY: validB2Config.secretAccessKey,
      });
      expect(result.success).toBe(true);
    });

    it('rejects STORAGE_PROVIDER=b2 when required credentials or config are missing', () => {
      const result = validateEnvConfig({
        ...baseProdEnv,
        STORAGE_PROVIDER: 'b2',
        B2_ENDPOINT: validB2Config.endpoint,
        B2_REGION: validB2Config.region,
        B2_BUCKET_NAME: validB2Config.bucketName,
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const missingFields = result.error.issues.map((i) => i.path.join('.'));
        expect(missingFields).toContain('B2_ACCESS_KEY_ID');
        expect(missingFields).toContain('B2_SECRET_ACCESS_KEY');
      }
    });

    it('rejects non-HTTPS or malformed B2_ENDPOINT', () => {
      const nonHttps = validateEnvConfig({
        ...baseProdEnv,
        STORAGE_PROVIDER: 'b2',
        B2_ENDPOINT: 'http://s3.us-east-005.backblazeb2.com',
        B2_REGION: validB2Config.region,
        B2_BUCKET_NAME: validB2Config.bucketName,
        B2_ACCESS_KEY_ID: validB2Config.accessKeyId,
        B2_SECRET_ACCESS_KEY: validB2Config.secretAccessKey,
      });
      expect(nonHttps.success).toBe(false);

      const badUrl = validateEnvConfig({
        ...baseProdEnv,
        STORAGE_PROVIDER: 'b2',
        B2_ENDPOINT: 'not-a-url',
        B2_REGION: validB2Config.region,
        B2_BUCKET_NAME: validB2Config.bucketName,
        B2_ACCESS_KEY_ID: validB2Config.accessKeyId,
        B2_SECRET_ACCESS_KEY: validB2Config.secretAccessKey,
      });
      expect(badUrl.success).toBe(false);
    });

    it('preserves local and r2 env validation compatibility', () => {
      expect(validateEnvConfig({ ...baseProdEnv, STORAGE_PROVIDER: 'local' }).success).toBe(true);
      expect(
        validateEnvConfig({
          ...baseProdEnv,
          STORAGE_PROVIDER: 'r2',
          R2_ACCOUNT_ID: 'acc-123',
          R2_ACCESS_KEY_ID: 'key-123',
          R2_SECRET_ACCESS_KEY: 'secret-123',
          R2_BUCKET_NAME: 'skillswap-r2',
        }).success
      ).toBe(true);
    });

    it('configures B2 S3Client with path-style addressing and WHEN_REQUIRED checksums', async () => {
      const provider = new B2StorageProvider(validB2Config);
      expect(provider.name).toBe('b2');
      expect(provider.getBucketName()).toBe('skillSwap-storage-test');

      const client = provider.getClient();
      expect(client.config.forcePathStyle).toBe(true);
      expect(await client.config.region()).toBe('us-east-005');
      expect(await client.config.requestChecksumCalculation()).toBe('WHEN_REQUIRED');
      expect(await client.config.responseChecksumValidation()).toBe('WHEN_REQUIRED');
    });

    it('throws instead of falling back silently when storageService initializes b2 with missing credentials', () => {
      const prevProvider = env.STORAGE_PROVIDER;
      const prevKey = env.B2_ACCESS_KEY_ID;
      try {
        (env as { STORAGE_PROVIDER: string }).STORAGE_PROVIDER = 'b2';
        (env as { B2_ACCESS_KEY_ID?: string }).B2_ACCESS_KEY_ID = undefined;
        expect(() => storageService.resetProvider()).toThrow(/missing or incomplete/i);
      } finally {
        (env as { STORAGE_PROVIDER: string }).STORAGE_PROVIDER = prevProvider;
        (env as { B2_ACCESS_KEY_ID?: string }).B2_ACCESS_KEY_ID = prevKey;
      }
    });

    it('treats b2 and r2 as cloud storage and local as non-cloud', () => {
      storageService.setProvider(new B2StorageProvider(validB2Config, new S3Client({ region: 'us-east-005' })));
      expect(storageService.isCloudStorage()).toBe(true);

      storageService.setProvider(
        new R2StorageProvider(
          {
            accountId: 'acc',
            accessKeyId: 'key',
            secretAccessKey: 'sec',
            bucketName: 'bucket',
          },
          new S3Client({ region: 'auto' })
        )
      );
      expect(storageService.isCloudStorage()).toBe(true);

      storageService.setProvider(new LocalStorageProvider());
      expect(storageService.isCloudStorage()).toBe(false);
    });
  });

  describe('2. B2StorageProvider operations, versioning cleanup, and error handling', () => {
    let sendMock: ReturnType<typeof vi.fn>;
    let provider: B2StorageProvider;

    beforeEach(() => {
      sendMock = vi.fn();
      const mockClient = {
        send: sendMock,
        config: {
          region: async () => 'us-east-005',
          endpoint: async () => ({ protocol: 'https:', hostname: 's3.us-east-005.backblazeb2.com', path: '/' }),
          credentials: async () => ({
            accessKeyId: validB2Config.accessKeyId,
            secretAccessKey: validB2Config.secretAccessKey,
          }),
        },
      } as unknown as S3Client;
      provider = new B2StorageProvider(validB2Config, mockClient);
    });

    it('uploads, downloads, checks existence, fetches metadata, and deletes objects', async () => {
      const payload = Buffer.from('%PDF-1.4 synthetic b2 payload');
      sendMock.mockResolvedValueOnce({});
      await provider.upload('11111111-1111-4111-8111-111111111111.pdf', payload, 'application/pdf');
      expect(sendMock.mock.calls[0][0]).toBeInstanceOf(PutObjectCommand);

      sendMock.mockResolvedValueOnce({
        Body: Readable.from([payload]),
        ContentLength: payload.length,
        ContentType: 'application/pdf',
      });
      const downloaded = await provider.download('11111111-1111-4111-8111-111111111111.pdf');
      expect(sendMock.mock.calls[1][0]).toBeInstanceOf(GetObjectCommand);
      expect(downloaded.size).toBe(payload.length);
      expect(downloaded.mimeType).toBe('application/pdf');

      const chunks: Buffer[] = [];
      for await (const chunk of downloaded.stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      expect(Buffer.concat(chunks).equals(payload)).toBe(true);

      sendMock.mockResolvedValueOnce({});
      expect(await provider.exists('11111111-1111-4111-8111-111111111111.pdf')).toBe(true);
      expect(sendMock.mock.calls[2][0]).toBeInstanceOf(HeadObjectCommand);

      sendMock.mockResolvedValueOnce({
        ContentLength: payload.length,
        ContentType: 'application/pdf',
        LastModified: new Date('2026-12-23T00:00:00Z'),
      });
      const meta = await provider.getMetadata('11111111-1111-4111-8111-111111111111.pdf');
      expect(meta.size).toBe(payload.length);
      expect(meta.mimeType).toBe('application/pdf');

      sendMock.mockResolvedValueOnce({});
      await provider.delete('11111111-1111-4111-8111-111111111111.pdf');
      expect(sendMock.mock.calls[4][0]).toBeInstanceOf(DeleteObjectCommand);
    });

    it('handles 404 NotFound cleanly for download, exists, metadata, and idempotent delete', async () => {
      const notFoundErr = Object.assign(new Error('NoSuchKey'), {
        name: 'NoSuchKey',
        $metadata: { httpStatusCode: 404 },
      });

      sendMock.mockRejectedValueOnce(notFoundErr);
      await expect(provider.download('missing.pdf')).rejects.toMatchObject({ statusCode: 404 });

      sendMock.mockRejectedValueOnce(notFoundErr);
      expect(await provider.exists('missing.pdf')).toBe(false);

      sendMock.mockRejectedValueOnce(notFoundErr);
      await expect(provider.getMetadata('missing.pdf')).rejects.toMatchObject({ statusCode: 404 });

      sendMock.mockRejectedValueOnce(notFoundErr);
      await expect(provider.delete('missing.pdf')).resolves.toBeUndefined();
    });

    it('propagates 500 AppError on failed upload or deletion', async () => {
      sendMock.mockRejectedValueOnce(new Error('AccessDenied'));
      await expect(provider.upload('key.pdf', Buffer.from('x'), 'application/pdf')).rejects.toMatchObject({
        statusCode: 500,
      });

      sendMock.mockRejectedValueOnce(new Error('NetworkTimeout'));
      await expect(provider.delete('key.pdf')).rejects.toMatchObject({
        statusCode: 500,
      });
    });

    it('purges only exact-key object versions and delete markers in deleteAllVersions', async () => {
      sendMock.mockResolvedValueOnce({
        IsTruncated: false,
        Versions: [
          { Key: 'target-key.txt', VersionId: 'v1' },
          { Key: 'target-key.txt-other', VersionId: 'v-unrelated' },
        ],
        DeleteMarkers: [{ Key: 'target-key.txt', VersionId: 'dm1' }],
      });
      sendMock.mockResolvedValueOnce({});

      const count = await provider.deleteAllVersions('target-key.txt');
      expect(count).toBe(2);
      expect(sendMock.mock.calls[0][0]).toBeInstanceOf(ListObjectVersionsCommand);
      const deleteCmd = sendMock.mock.calls[1][0] as DeleteObjectsCommand;
      expect(deleteCmd).toBeInstanceOf(DeleteObjectsCommand);
      expect(deleteCmd.input.Delete?.Objects).toEqual([
        { Key: 'target-key.txt', VersionId: 'v1' },
        { Key: 'target-key.txt', VersionId: 'dm1' },
      ]);
    });

    it('generates short-lived path-style presigned URLs clamped to 300 seconds', async () => {
      const realB2 = new B2StorageProvider(validB2Config);
      const signed = await realB2.getDownloadUrl('11111111-1111-4111-8111-111111111111.pdf', 3600);
      expect(signed).toContain('https://s3.us-east-005.backblazeb2.com/skillSwap-storage-test/');
      expect(signed).toContain('X-Amz-Expires=300');
      expect(signed).not.toContain(validB2Config.secretAccessKey);
    });
  });

  describe('3. Resource API authorization & reconciliation with active B2 provider', () => {
    const owner = { userId: 'b2-owner-1', email: 'owner@skillswap.edu' };
    const intruder = { userId: 'b2-intruder-2', email: 'intruder@skillswap.edu' };
    const ownerToken = generateAccessToken(owner);
    const intruderToken = generateAccessToken(intruder);

    it('enforces resource authorization for B2 uploads, presigned URLs, and rejects cross-account access', async () => {
      const b2Provider = new B2StorageProvider(validB2Config);
      const uploadSpy = vi.spyOn(b2Provider, 'upload').mockResolvedValue(undefined);
      const signedSpy = vi
        .spyOn(b2Provider, 'getDownloadUrl')
        .mockResolvedValue('https://s3.us-east-005.backblazeb2.com/skillSwap-storage-test/mock-signed?X-Amz-Expires=300');
      storageService.setProvider(b2Provider);

      vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ isEmailVerified: true } as any);
      vi.spyOn(prisma.learningResource, 'create').mockImplementation((async ({ data }: any) => ({
        id: 'res-b2-1',
        creatorId: data.creatorId,
        sessionId: null,
        targetUserId: null,
        type: data.type,
        title: data.title,
        description: null,
        content: null,
        url: null,
        language: null,
        fileKey: data.fileKey,
        fileName: data.fileName,
        fileSize: data.fileSize,
        mimeType: data.mimeType,
        isPrivate: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        creator: { fullName: 'B2 Owner', avatarUrl: null },
        session: null,
      })) as any);

      const pdfBuffer = Buffer.from('%PDF-1.4\n%%EOF\n', 'utf8');
      const createRes = await request(app)
        .post('/api/resources')
        .set('Authorization', `Bearer ${ownerToken}`)
        .field('title', 'Private B2 Notes')
        .field('type', 'DOCUMENT')
        .field('isPrivate', 'true')
        .attach('file', pdfBuffer, { filename: 'notes.pdf', contentType: 'application/pdf' });

      expect(createRes.status).toBe(201);
      expect(uploadSpy).toHaveBeenCalledTimes(1);
      const savedKey = createRes.body.data.fileKey;

      vi.spyOn(prisma.learningResource, 'findUnique').mockResolvedValue({
        id: 'res-b2-1',
        creatorId: owner.userId,
        sessionId: null,
        targetUserId: null,
        type: 'DOCUMENT',
        title: 'Private B2 Notes',
        fileKey: savedKey,
        fileName: 'notes.pdf',
        fileSize: pdfBuffer.length,
        mimeType: 'application/pdf',
        isPrivate: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        creator: { fullName: 'B2 Owner', avatarUrl: null },
        session: null,
      } as any);

      // Owner gets short-lived signed URL
      const ownerDl = await request(app)
        .get('/api/resources/res-b2-1/download?format=json')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(ownerDl.status).toBe(200);
      expect(signedSpy).toHaveBeenCalledWith(savedKey, 300);
      expect(ownerDl.body.data.downloadUrl).toContain('skillSwap-storage-test');

      // Unauthorized user is blocked with 403
      const intruderDl = await request(app)
        .get('/api/resources/res-b2-1/download?format=json')
        .set('Authorization', `Bearer ${intruderToken}`);
      expect(intruderDl.status).toBe(403);
    });

    it('reconciles orphan B2 storage keys via storageService.deleteFile', async () => {
      const b2Provider = new B2StorageProvider(validB2Config);
      const deleteSpy = vi.spyOn(b2Provider, 'delete').mockResolvedValue(undefined);
      storageService.setProvider(b2Provider);

      const fileKey = '22222222-2222-4222-8222-222222222222.pdf';
      const task = await storageReconciliation.recordOrphanStorageKey(fileKey, 'DB_CREATE_FAILED_STORAGE_ORPHAN');

      const summary = await storageReconciliation.retryReconciliations({
        storageService,
        prisma: prisma as any,
        force: true,
        taskIds: [task.id],
      });

      expect(deleteSpy).toHaveBeenCalledWith(fileKey);
      expect(summary.succeeded).toBe(1);
      expect(summary.failed).toBe(0);

      await storageReconciliation.deleteTasks([task.id]);
    });
  });
});
