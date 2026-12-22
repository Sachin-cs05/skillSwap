import type { Request, Response, NextFunction } from 'express';
import { HTTP_STATUS, type CreateResourceInput, type ResourceType } from '@skillswap/shared';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  createResource,
  listResources,
  getResourceById,
  updateResource,
  deleteResource,
} from '../services/resource.service.js';
import { storageService } from '../services/storage.service.js';
import { AppError } from '../middleware/errorHandler.js';
import { createResourceBodySchema, updateResourceBodySchema } from '../validations/realtime.validation.js';

export async function handleCreateResource(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const creatorId = req.user!.id;
    const parsed = createResourceBodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid resource payload', HTTP_STATUS.BAD_REQUEST);
    }
    const file = req.file;

    const resource = await createResource(
      creatorId,
      {
        ...parsed.data,
        type: parsed.data.type as CreateResourceInput['type'],
        description: parsed.data.description ?? undefined,
        content: parsed.data.content ?? undefined,
        url: parsed.data.url ?? undefined,
        language: (parsed.data.language || parsed.data.codeLanguage) ?? undefined,
        sessionId: parsed.data.sessionId ?? undefined,
        targetUserId: parsed.data.targetUserId ?? undefined,
        isPrivate:
          typeof parsed.data.isPrivate === 'string'
            ? parsed.data.isPrivate === 'true'
            : parsed.data.isPrivate,
      },
      file
    );
    sendSuccess(res, resource, HTTP_STATUS.CREATED, 'Resource created successfully');
  } catch (error) {
    next(error);
  }
}

export async function handleListResources(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const type = req.query.type as ResourceType | undefined;
    const notesOnly = req.query.notesOnly === 'true';

    const resources = await listResources(userId, { type, notesOnly });
    sendSuccess(res, resources, HTTP_STATUS.OK);
  } catch (error) {
    next(error);
  }
}

export async function handleGetSessionResources(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const { sessionId } = req.params;

    const resources = await listResources(userId, { sessionId: sessionId as string });
    sendSuccess(res, resources, HTTP_STATUS.OK);
  } catch (error) {
    next(error);
  }
}

export async function handleGetResourceById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const { resourceId } = req.params;

    const resource = await getResourceById(userId, resourceId as string);
    sendSuccess(res, resource, HTTP_STATUS.OK);
  } catch (error) {
    next(error);
  }
}

export async function handleDownloadFile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const { resourceId } = req.params;

    const resource = await getResourceById(userId, resourceId as string);
    if (!resource.fileKey) {
      res.status(404).json({ success: false, error: { message: 'No file attachment on this resource' } });
      return;
    }

    // If client requested JSON presigned URL and cloud storage is active
    if ((req.query.format === 'json' || req.query.presigned === 'true') && storageService.isCloudStorage()) {
      const presignedUrl = await storageService.getDownloadUrl(resource.fileKey, 300);
      sendSuccess(res, { downloadUrl: presignedUrl, expiresInSeconds: 300 }, HTTP_STATUS.OK);
      return;
    }

    // If client requested presigned redirect and cloud storage is active, generate short-lived signed URL
    if (req.query.redirect === 'true' && storageService.isCloudStorage()) {
      const presignedUrl = await storageService.getDownloadUrl(resource.fileKey, 300);
      res.redirect(presignedUrl);
      return;
    }

    const { stream, size } = await storageService.getFileStream(resource.fileKey);

    res.setHeader('Content-Type', resource.mimeType || 'application/octet-stream');
    res.setHeader('Content-Length', size);
    const safeDownloadName = (resource.fileName || 'download').replace(/[\r\n"\\/]/g, '_');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(safeDownloadName)}"`
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');

    stream.pipe(res);
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateResource(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const { resourceId } = req.params;
    const parsed = updateResourceBodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message || 'Invalid resource update payload', HTTP_STATUS.BAD_REQUEST);
    }

    const updated = await updateResource(userId, resourceId as string, {
      ...parsed.data,
      description: parsed.data.description ?? undefined,
      content: parsed.data.content ?? undefined,
      url: parsed.data.url ?? undefined,
      language: parsed.data.language ?? undefined,
      isPrivate:
        typeof parsed.data.isPrivate === 'string'
          ? parsed.data.isPrivate === 'true'
          : parsed.data.isPrivate,
    });
    sendSuccess(res, updated, HTTP_STATUS.OK, 'Resource updated successfully');
  } catch (error) {
    next(error);
  }
}

export async function handleDeleteResource(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const { resourceId } = req.params;

    await deleteResource(userId, resourceId as string);
    sendSuccess(res, null, HTTP_STATUS.OK, 'Resource deleted successfully');
  } catch (error) {
    next(error);
  }
}
