import { z } from 'zod';

const MAX_CANVAS_COORD = 100000;
const MAX_STROKE_WIDTH = 100;
const MAX_POINTS_PER_ELEMENT = 5000;
const MAX_WHITEBOARD_TEXT_LENGTH = 5000;
const MAX_DRAW_STEP_BYTES = 128 * 1024;
const MAX_SIGNAL_BYTES = 64 * 1024;

const finiteCoord = z.number().finite().min(-MAX_CANVAS_COORD).max(MAX_CANVAS_COORD);

export const whiteboardToolSchema = z.enum([
  'select',
  'pen',
  'eraser',
  'line',
  'arrow',
  'rectangle',
  'circle',
  'text',
]);

export const whiteboardPointSchema = z.object({
  x: finiteCoord,
  y: finiteCoord,
});

export const whiteboardElementSchema = z
  .object({
    id: z.string().trim().min(1).max(128),
    type: whiteboardToolSchema,
    x: finiteCoord,
    y: finiteCoord,
    width: z.number().finite().min(-MAX_CANVAS_COORD).max(MAX_CANVAS_COORD).optional(),
    height: z.number().finite().min(-MAX_CANVAS_COORD).max(MAX_CANVAS_COORD).optional(),
    endX: finiteCoord.optional(),
    endY: finiteCoord.optional(),
    points: z.array(whiteboardPointSchema).max(MAX_POINTS_PER_ELEMENT).optional(),
    text: z.string().max(MAX_WHITEBOARD_TEXT_LENGTH).optional(),
    color: z.string().trim().min(1).max(64),
    strokeWidth: z.number().finite().positive().max(MAX_STROKE_WIDTH),
    fontSize: z.number().finite().min(4).max(200).optional(),
    fillColor: z.string().trim().max(64).optional(),
  })
  .strict();

export const whiteboardDrawStepActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('element:add'),
    element: whiteboardElementSchema,
  }),
  z.object({
    type: z.literal('element:update'),
    element: whiteboardElementSchema,
  }),
  z.object({
    type: z.literal('element:delete'),
    elementId: z.string().trim().min(1).max(128),
  }),
  z.object({
    type: z.literal('clear'),
  }),
]);

export const whiteboardDrawStepPayloadSchema = z
  .object({
    roomId: z.string().trim().min(1).max(128),
    boardId: z.string().trim().min(1).max(128),
    step: whiteboardDrawStepActionSchema,
  })
  .refine(
    (payload) => Buffer.byteLength(JSON.stringify(payload), 'utf8') <= MAX_DRAW_STEP_BYTES,
    { message: 'Whiteboard draw payload exceeds maximum allowed size' }
  );

export const whiteboardInitPayloadSchema = z.object({
  roomId: z.string().trim().min(1).max(128),
  boardId: z.string().trim().min(1).max(128).optional(),
});

export const whiteboardClearPayloadSchema = z.object({
  roomId: z.string().trim().min(1).max(128),
  boardId: z.string().trim().min(1).max(128),
});

export const whiteboardSavePayloadSchema = z.object({
  roomId: z.string().trim().min(1).max(128),
  boardId: z.string().trim().min(1).max(128).optional(),
  description: z.string().trim().max(500).optional(),
});

export const whiteboardCursorPayloadSchema = z.object({
  roomId: z.string().trim().min(1).max(128),
  x: finiteCoord,
  y: finiteCoord,
});

export const studyRoomJoinPayloadSchema = z.object({
  roomId: z.string().trim().min(1).max(128),
});

export const studyRoomSignalPayloadSchema = z
  .object({
    roomId: z.string().trim().min(1).max(128),
    targetUserId: z.string().trim().min(1).max(128),
    signal: z.record(z.string(), z.unknown()),
  })
  .refine(
    (payload) => Buffer.byteLength(JSON.stringify(payload.signal), 'utf8') <= MAX_SIGNAL_BYTES,
    { message: 'Signaling payload exceeds maximum allowed size' }
  );

export const createStudyRoomBodySchema = z.object({
  title: z.string().trim().min(1, 'Room title is required').max(150),
  topic: z.string().trim().min(1, 'Room topic is required').max(200),
  description: z.string().trim().max(2000).optional().nullable(),
  sessionId: z.string().trim().min(1).max(128).optional().nullable(),
  inviteeIds: z.array(z.string().trim().min(1).max(128)).max(50).optional(),
});

export const updateStudyRoomBodySchema = z.object({
  title: z.string().trim().min(1).max(150).optional(),
  topic: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(2000).optional().nullable(),
});

export const addStudyRoomParticipantBodySchema = z.object({
  userId: z.string().trim().min(1).max(128),
  role: z.enum(['OWNER', 'EDITOR', 'VIEWER']).optional(),
});

export const updateStudyRoomParticipantRoleBodySchema = z.object({
  role: z.enum(['OWNER', 'EDITOR', 'VIEWER']),
});

export const saveWhiteboardBodySchema = z.object({
  boardId: z.string().trim().min(1).max(128).optional(),
  description: z.string().trim().max(500).optional(),
});
