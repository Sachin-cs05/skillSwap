import { z } from 'zod';

const MAX_MESSAGE_CONTENT_LENGTH = 5000;
const MAX_METADATA_BYTES = 16 * 1024;
const MAX_WEBRTC_SIGNAL_BYTES = 64 * 1024;

export const conversationIdParamSchema = z
  .string()
  .trim()
  .min(1, 'Conversation ID is required')
  .max(128);

export const socketMessageSendSchema = z
  .object({
    conversationId: conversationIdParamSchema,
    content: z
      .string()
      .trim()
      .min(1, 'Message content cannot be empty')
      .max(MAX_MESSAGE_CONTENT_LENGTH, `Message cannot exceed ${MAX_MESSAGE_CONTENT_LENGTH} characters`),
    type: z.enum(['TEXT', 'CODE', 'SYSTEM']).optional(),
    metadata: z.record(z.string(), z.unknown()).nullable().optional(),
    clientTempId: z.string().trim().max(128).optional(),
  })
  .refine(
    (p) => !p.metadata || Buffer.byteLength(JSON.stringify(p.metadata), 'utf8') <= MAX_METADATA_BYTES,
    { message: 'Message metadata exceeds maximum allowed size' }
  );

export const callInvitePayloadSchema = z.object({
  receiverId: z.string().trim().min(1, 'Receiver ID is required').max(128),
  type: z.enum(['AUDIO', 'VIDEO']).optional(),
});

export const callIdPayloadSchema = z.object({
  callId: z.string().trim().min(1, 'Call ID is required').max(128),
  reason: z.string().trim().max(250).optional(),
});

export const callSdpPayloadSchema = z
  .object({
    callId: z.string().trim().min(1).max(128),
    receiverId: z.string().trim().min(1).max(128),
    sdp: z.unknown(),
  })
  .refine(
    (p) => p.sdp !== undefined && p.sdp !== null && Buffer.byteLength(JSON.stringify(p.sdp), 'utf8') <= MAX_WEBRTC_SIGNAL_BYTES,
    { message: 'SDP payload exceeds maximum allowed size' }
  );

export const callIcePayloadSchema = z
  .object({
    callId: z.string().trim().min(1).max(128),
    receiverId: z.string().trim().min(1).max(128),
    candidate: z.unknown(),
  })
  .refine(
    (p) =>
      p.candidate !== undefined &&
      p.candidate !== null &&
      Buffer.byteLength(JSON.stringify(p.candidate), 'utf8') <= MAX_WEBRTC_SIGNAL_BYTES,
    { message: 'ICE candidate payload exceeds maximum allowed size' }
  );

export const createResourceBodySchema = z.object({
  title: z.string().trim().min(1, 'Resource title is required').max(200),
  type: z.enum(['NOTE', 'CODE', 'CODE_SNIPPET', 'LINK', 'DOCUMENT']),
  description: z.string().trim().max(2000).optional().nullable(),
  content: z.string().max(500000).optional().nullable(),
  url: z.string().trim().max(2048).optional().nullable(),
  language: z.string().trim().max(40).optional().nullable(),
  codeLanguage: z.string().trim().max(40).optional().nullable(),
  sessionId: z.string().trim().min(1).max(128).optional().nullable(),
  targetUserId: z.string().trim().min(1).max(128).optional().nullable(),
  isPrivate: z.union([z.boolean(), z.enum(['true', 'false'])]).optional(),
});

export const updateResourceBodySchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(2000).optional().nullable(),
  content: z.string().max(500000).optional().nullable(),
  url: z.string().trim().max(2048).optional().nullable(),
  language: z.string().trim().max(40).optional().nullable(),
  isPrivate: z.union([z.boolean(), z.enum(['true', 'false'])]).optional(),
});
