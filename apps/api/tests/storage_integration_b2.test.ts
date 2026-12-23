import { describe, it, expect, afterAll } from 'vitest';
import crypto from 'node:crypto';
import { B2StorageProvider } from '../src/services/storage/b2.provider.js';

const isProduction = process.env.NODE_ENV === 'production';
const isExplicitlyEnabled = process.env.B2_INTEGRATION_TESTS === 'true';
const testBucket = process.env.B2_TEST_BUCKET;
const accessKeyId = process.env.B2_ACCESS_KEY_ID || '';
const secretAccessKey = process.env.B2_SECRET_ACCESS_KEY || '';
const endpoint = process.env.B2_ENDPOINT || 'https://s3.us-east-005.backblazeb2.com';
const region = process.env.B2_REGION || 'us-east-005';
const shouldRun =
  isExplicitlyEnabled &&
  Boolean(testBucket) &&
  Boolean(accessKeyId) &&
  Boolean(secretAccessKey) &&
  !isProduction;

describe('Task 4.4.5 — Live Backblaze B2 Integration Tests (Gated)', () => {
  if (isProduction) {
    it('strictly refuses to run live B2 integration tests in production environment', () => {
      expect(isProduction).toBe(true);
    });
    return;
  }

  if (!shouldRun) {
    it.skip('SKIPPED — REAL B2 CREDENTIALS NOT CONFIGURED (Gated by B2_INTEGRATION_TESTS=true, B2_TEST_BUCKET, B2_ACCESS_KEY_ID, B2_SECRET_ACCESS_KEY)', () => {
      console.log(
        '[B2_INTEGRATION_TESTS] Skipped live Backblaze B2 integration tests. Zero real B2 requests were issued.'
      );
    });
    return;
  }

  const b2Provider = new B2StorageProvider({
    endpoint,
    region,
    bucketName: testBucket!,
    accessKeyId,
    secretAccessKey,
  });

  const testKey = `test-b2-synthetic-${crypto.randomUUID()}.txt`;
  const syntheticContent = `SkillSwap Live B2 Test Payload - ${new Date().toISOString()} - ${crypto.randomBytes(32).toString('hex')}`;
  const syntheticBuffer = Buffer.from(syntheticContent, 'utf-8');
  const expectedHash = crypto.createHash('sha256').update(syntheticBuffer).digest('hex');

  afterAll(async () => {
    try {
      // Purge all object versions and delete markers created strictly for testKey
      await b2Provider.deleteAllVersions(testKey);
    } catch (err) {
      console.error('[B2_INTEGRATION_TESTS] Cleanup error:', err);
    }
  });

  it('1. uploads synthetic object and verifies existence and metadata in B2 test bucket', async () => {
    await b2Provider.upload(testKey, syntheticBuffer, 'text/plain');

    const exists = await b2Provider.exists(testKey);
    expect(exists).toBe(true);

    const metadata = await b2Provider.getMetadata(testKey);
    expect(metadata.size).toBe(syntheticBuffer.length);
    expect(metadata.mimeType).toContain('text/plain');
  });

  it('2. downloads uploaded object and verifies byte-for-byte SHA-256 integrity', async () => {
    const { stream, size, mimeType } = await b2Provider.download(testKey);
    expect(size).toBe(syntheticBuffer.length);
    expect(mimeType).toContain('text/plain');

    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const downloadedBuffer = Buffer.concat(chunks);
    const downloadedHash = crypto.createHash('sha256').update(downloadedBuffer).digest('hex');

    expect(downloadedHash).toBe(expectedHash);
    expect(downloadedBuffer.toString('utf-8')).toBe(syntheticContent);
  });

  it('3. generates valid short-lived presigned URL (300s) and fetches object cleanly', async () => {
    const signedUrl = await b2Provider.getDownloadUrl(testKey, 300);
    expect(signedUrl).toContain(testBucket!);
    expect(signedUrl).toContain('X-Amz-Expires=300');

    const res = await fetch(signedUrl);
    expect(res.ok).toBe(true);
    const body = await res.text();
    expect(body).toBe(syntheticContent);
  });

  it('4. deletes synthetic test object and purges its B2 versions cleanly', async () => {
    await b2Provider.delete(testKey);
    expect(await b2Provider.exists(testKey)).toBe(false);

    const purgedCount = await b2Provider.deleteAllVersions(testKey);
    expect(purgedCount).toBeGreaterThanOrEqual(1);
    expect(await b2Provider.exists(testKey)).toBe(false);
  });
});
