import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  HeadObjectCommand,
  ListObjectVersionsCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Readable } from 'node:stream';
import type { StorageProvider, B2Config, FileMetadata } from './storage.types.js';
import { AppError } from '../../middleware/errorHandler.js';
import { HTTP_STATUS } from '@skillswap/shared';
import { logger } from '../../utils/logger.js';

/**
 * Backblaze B2 S3-compatible storage provider.
 * Uses path-style addressing and WHEN_REQUIRED checksum modes for B2 compatibility.
 */
export class B2StorageProvider implements StorageProvider {
  readonly name = 'b2';
  private client: S3Client;
  private bucketName: string;

  constructor(config: B2Config, customClient?: S3Client) {
    if (!config.bucketName?.trim()) {
      throw new AppError('Backblaze B2 bucket name is required', HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }

    this.bucketName = config.bucketName.trim();

    if (customClient) {
      this.client = customClient;
      return;
    }

    if (
      !config.endpoint?.trim() ||
      !config.region?.trim() ||
      !config.accessKeyId?.trim() ||
      !config.secretAccessKey?.trim()
    ) {
      throw new AppError(
        'Backblaze B2 configuration is incomplete',
        HTTP_STATUS.INTERNAL_SERVER_ERROR
      );
    }

    let parsedEndpoint: URL;
    try {
      parsedEndpoint = new URL(config.endpoint.trim());
    } catch {
      throw new AppError('Invalid Backblaze B2 endpoint URL', HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }

    if (parsedEndpoint.protocol !== 'https:') {
      throw new AppError(
        'Backblaze B2 endpoint must use HTTPS',
        HTTP_STATUS.INTERNAL_SERVER_ERROR
      );
    }

    this.client = new S3Client({
      region: config.region.trim(),
      endpoint: parsedEndpoint.origin,
      credentials: {
        accessKeyId: config.accessKeyId.trim(),
        secretAccessKey: config.secretAccessKey.trim(),
      },
      // B2 requires path-style requests (especially for mixed-case bucket names)
      forcePathStyle: true,
      // Prevent AWS SDK v3 default CRC32 headers that B2 S3-compatible API can reject
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      maxAttempts: 3,
    });
  }

  getClient(): S3Client {
    return this.client;
  }

  getBucketName(): string {
    return this.bucketName;
  }

  async upload(fileKey: string, buffer: Buffer, mimeType: string): Promise<void> {
    try {
      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: fileKey,
        Body: buffer,
        ContentType: mimeType,
      });

      await this.client.send(command);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('[B2_STORAGE] Failed to upload object to Backblaze B2', {
        fileKey,
        bucket: this.bucketName,
        error: msg,
      });
      throw new AppError(`Storage error: Failed to save file (${msg})`, HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  async download(fileKey: string): Promise<{ stream: Readable; size: number; mimeType?: string }> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: fileKey,
      });

      const response = await this.client.send(command);

      if (!response.Body) {
        throw new AppError('Requested file content is empty or unavailable', HTTP_STATUS.NOT_FOUND);
      }

      return {
        stream: response.Body as unknown as Readable,
        size: response.ContentLength ?? 0,
        mimeType: response.ContentType,
      };
    } catch (err: unknown) {
      const e = err as { name?: string; message?: string; $metadata?: { httpStatusCode?: number } } | null;
      if (e?.name === 'NoSuchKey' || e?.name === 'NotFound' || e?.$metadata?.httpStatusCode === 404) {
        throw new AppError('Requested file not found in storage', HTTP_STATUS.NOT_FOUND);
      }
      const msg = e?.message || String(err);
      logger.error('[B2_STORAGE] Failed to download object from Backblaze B2', {
        fileKey,
        bucket: this.bucketName,
        error: msg,
      });
      throw new AppError(`Storage error: Failed to retrieve file (${msg})`, HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  async getDownloadUrl(fileKey: string, expiresInSeconds: number = 300): Promise<string> {
    const clampedExpiry = Math.min(Math.max(1, Number(expiresInSeconds) || 300), 300);
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: fileKey,
      });

      return await getSignedUrl(this.client, command, { expiresIn: clampedExpiry });
    } catch (err: unknown) {
      logger.error('[B2_STORAGE] Failed to generate presigned download URL', {
        fileKey,
        error: err instanceof Error ? err.message : String(err),
      });
      throw new AppError('Failed to generate secure download link', HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  async delete(fileKey: string): Promise<void> {
    try {
      const command = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: fileKey,
      });

      await this.client.send(command);
    } catch (err: unknown) {
      const e = err as { name?: string; message?: string; $metadata?: { httpStatusCode?: number } } | null;
      if (e?.name === 'NoSuchKey' || e?.name === 'NotFound' || e?.$metadata?.httpStatusCode === 404) {
        return;
      }
      const msg = e?.message || String(err);
      logger.error('[B2_STORAGE] Failed to delete object from Backblaze B2', {
        fileKey,
        error: msg,
      });
      throw new AppError(`Storage deletion error: ${msg}`, HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * Permanently removes all object versions and delete markers for an exact key.
   * Useful for cleaning up versioned B2 buckets (e.g. integration test artifacts).
   */
  async deleteAllVersions(fileKey: string): Promise<number> {
    let deletedCount = 0;
    let keyMarker: string | undefined;
    let versionIdMarker: string | undefined;
    let hasMore = true;

    do {
      const listRes = await this.client.send(
        new ListObjectVersionsCommand({
          Bucket: this.bucketName,
          Prefix: fileKey,
          KeyMarker: keyMarker,
          VersionIdMarker: versionIdMarker,
        })
      );

      const targets: Array<{ Key: string; VersionId: string }> = [];
      for (const v of listRes.Versions ?? []) {
        if (v.Key === fileKey && v.VersionId) {
          targets.push({ Key: v.Key, VersionId: v.VersionId });
        }
      }
      for (const dm of listRes.DeleteMarkers ?? []) {
        if (dm.Key === fileKey && dm.VersionId) {
          targets.push({ Key: dm.Key, VersionId: dm.VersionId });
        }
      }

      if (targets.length > 0) {
        await this.client.send(
          new DeleteObjectsCommand({
            Bucket: this.bucketName,
            Delete: { Objects: targets, Quiet: true },
          })
        );
        deletedCount += targets.length;
      }

      hasMore = Boolean(listRes.IsTruncated);
      if (hasMore) {
        keyMarker = listRes.NextKeyMarker;
        versionIdMarker = listRes.NextVersionIdMarker;
      }
    } while (hasMore);

    return deletedCount;
  }

  async exists(fileKey: string): Promise<boolean> {
    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: fileKey,
      });

      await this.client.send(command);
      return true;
    } catch (err: unknown) {
      const e = err as { name?: string; message?: string; $metadata?: { httpStatusCode?: number } } | null;
      if (e?.name === 'NotFound' || e?.name === 'NoSuchKey' || e?.$metadata?.httpStatusCode === 404) {
        return false;
      }
      logger.error('[B2_STORAGE] HeadObject error in exists check', {
        fileKey,
        error: e?.message || String(err),
      });
      return false;
    }
  }

  async getMetadata(fileKey: string): Promise<FileMetadata> {
    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: fileKey,
      });

      const response = await this.client.send(command);
      return {
        size: response.ContentLength ?? 0,
        mimeType: response.ContentType,
        lastModified: response.LastModified,
      };
    } catch (err: unknown) {
      const e = err as { name?: string; message?: string; $metadata?: { httpStatusCode?: number } } | null;
      if (e?.name === 'NotFound' || e?.name === 'NoSuchKey' || e?.$metadata?.httpStatusCode === 404) {
        throw new AppError('Requested file not found in storage', HTTP_STATUS.NOT_FOUND);
      }
      throw new AppError(`Storage metadata error: ${e?.message || String(err)}`, HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
  }
}
