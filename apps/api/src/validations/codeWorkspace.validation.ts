import { z } from 'zod';

const MAX_YJS_UPDATE_BYTES = 256 * 1024;
const MAX_AWARENESS_BYTES = 16 * 1024;

const byteArraySchema = (maxBytes: number, label: string) =>
  z
    .array(z.number().int().min(0).max(255))
    .min(1, `${label} cannot be empty`)
    .max(maxBytes, `${label} exceeds maximum allowed size (${maxBytes} bytes)`);

export const createCodeWorkspaceBodySchema = z.object({
  title: z.string().trim().min(1, 'Workspace title is required').max(150),
  description: z.string().trim().max(2000).optional().nullable(),
  sessionId: z.string().trim().min(1).max(128).optional().nullable(),
  language: z.string().trim().max(40).optional(),
  participantIds: z.array(z.string().trim().min(1).max(128)).max(50).optional(),
});

export const updateCodeWorkspaceBodySchema = z.object({
  title: z.string().trim().min(1).max(150).optional(),
  description: z.string().trim().max(2000).optional().nullable(),
});

export const addCodeParticipantBodySchema = z.object({
  userId: z.string().trim().min(1, 'User ID is required').max(128),
  role: z.enum(['EDITOR', 'VIEWER']).optional(),
});

export const updateCodeParticipantRoleBodySchema = z.object({
  role: z.enum(['OWNER', 'EDITOR', 'VIEWER']),
});

export const createCodeDocumentBodySchema = z.object({
  title: z.string().trim().min(1, 'Document title is required').max(150),
  language: z.string().trim().min(1).max(40).optional(),
  content: z.string().max(500000).optional(),
});

export const updateCodeDocumentBodySchema = z.object({
  title: z.string().trim().min(1).max(150).optional(),
  language: z.string().trim().min(1).max(40).optional(),
});

export const saveCodeDocumentBodySchema = z.object({
  description: z.string().trim().max(500).optional(),
});

export const codeJoinPayloadSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  documentId: z.string().trim().min(1).max(128),
});

export const codeDocUpdatePayloadSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  documentId: z.string().trim().min(1).max(128),
  update: byteArraySchema(MAX_YJS_UPDATE_BYTES, 'Yjs document update'),
});

export const codeAwarenessPayloadSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  documentId: z.string().trim().min(1).max(128),
  update: byteArraySchema(MAX_AWARENESS_BYTES, 'Awareness update'),
});

export const codeSavePayloadSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  documentId: z.string().trim().min(1).max(128),
  description: z.string().trim().max(500).optional(),
});
