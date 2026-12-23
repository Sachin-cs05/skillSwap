import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { validateEnvConfig } from '../src/config/env.js';
import { registerSchema } from '../src/validations/auth.validation.js';
import { deleteAccountSchema } from '../src/validations/trust.validation.js';
import {
  createStudyRoomBodySchema,
  studyRoomSignalPayloadSchema,
  whiteboardElementSchema,
} from '../src/validations/studyRoom.validation.js';
import { callSdpPayloadSchema } from '../src/validations/realtime.validation.js';

describe('Zod v4 Migration & Security Validation Regression', () => {
  describe('1. Zod v4 literal error handling and API error contract', () => {
    it('rejects acceptedTerms !== true with the preserved error message', () => {
      const result = registerSchema.safeParse({
        email: 'student@university.edu',
        password: 'StrongPassword123!',
        firstName: 'Ada',
        lastName: 'Lovelace',
        college: 'Engineering Institute',
        degree: 'B.Tech',
        branch: 'Computer Science',
        semester: '5',
        acceptedTerms: false,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = result.error.issues.find((entry) => entry.path.join('.') === 'acceptedTerms');
        expect(issue?.message).toBe('You must accept the terms and privacy policy to register');
      }
    });

    it('rejects invalid deleteAccount confirmation literal with the preserved error message', () => {
      const result = deleteAccountSchema.safeParse({
        password: 'StrongPassword123!',
        confirmation: 'delete',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = result.error.issues.find((entry) => entry.path.join('.') === 'confirmation');
        expect(issue?.message).toBe('Please type DELETE to confirm account deletion');
      }
    });

    it('preserves VALIDATION_ERROR response format on HTTP routes', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'not-an-email',
          password: 'short',
          acceptedTerms: false,
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error?.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(res.body.error?.details)).toBe(true);
      expect(res.body.error.details.length).toBeGreaterThan(0);
      expect(res.body.error.details[0]).toHaveProperty('field');
      expect(res.body.error.details[0]).toHaveProperty('message');
      expect(res.body.error.details[0]).toHaveProperty('code');
    });
  });

  describe('2. Environment boolean string and production validation', () => {
    const baseProdEnv = {
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/skillswap',
      JWT_ACCESS_SECRET: 'a'.repeat(40),
      JWT_REFRESH_SECRET: 'b'.repeat(40),
      COOKIE_SECRET: 'c'.repeat(40),
      WEB_ORIGIN: 'https://skillswap.example.com',
      APP_BASE_URL: 'https://skillswap.example.com',
      ALLOW_LOCAL_HTTP_PRODUCTION: 'false',
      STORAGE_RECONCILIATION_ENABLED: 'false',
    };

    it('treats "false" string flags as false rather than truthy', () => {
      const parsed = validateEnvConfig(baseProdEnv);
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.ALLOW_LOCAL_HTTP_PRODUCTION).toBe(false);
        expect(parsed.data.STORAGE_RECONCILIATION_ENABLED).toBe(false);
      }
    });

    it('rejects localhost HTTP origins in production when ALLOW_LOCAL_HTTP_PRODUCTION="false"', () => {
      const parsed = validateEnvConfig({
        ...baseProdEnv,
        WEB_ORIGIN: 'http://localhost:5173',
        ALLOW_LOCAL_HTTP_PRODUCTION: 'false',
      });

      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        expect(parsed.error.issues.some((issue) => issue.code === 'custom')).toBe(true);
      }
    });
  });

  describe('3. Bounded collections, strict objects, and payload byte limits', () => {
    it('rejects oversized inviteeIds collections (> 50) without unbounded parsing', () => {
      const oversizedInvitees = Array.from({ length: 51 }, (_, index) => `user-${index + 1}`);
      const result = createStudyRoomBodySchema.safeParse({
        title: 'Algorithms Study Group',
        topic: 'Dynamic Programming',
        inviteeIds: oversizedInvitees,
      });

      expect(result.success).toBe(false);
    });

    it('rejects oversized whiteboard points arrays (> 5000) and unknown keys on strict element schema', () => {
      const oversizedPoints = Array.from({ length: 5001 }, (_, index) => ({
        x: index % 100,
        y: index % 100,
      }));

      const tooManyPoints = whiteboardElementSchema.safeParse({
        id: 'stroke-1',
        type: 'pen',
        x: 10,
        y: 20,
        points: oversizedPoints,
      });
      expect(tooManyPoints.success).toBe(false);

      const unknownKey = whiteboardElementSchema.safeParse({
        id: 'stroke-2',
        type: 'pen',
        x: 10,
        y: 20,
        unexpectedAdminFlag: true,
      });
      expect(unknownKey.success).toBe(false);
    });

    it('rejects oversized WebRTC signaling payloads exceeding 64 KiB', () => {
      const largeSignal = { sdp: 'x'.repeat(65 * 1024) };

      const roomSignalResult = studyRoomSignalPayloadSchema.safeParse({
        roomId: 'room-1',
        targetUserId: 'user-2',
        signal: largeSignal,
      });
      expect(roomSignalResult.success).toBe(false);

      const callSignalResult = callSdpPayloadSchema.safeParse({
        callId: 'call-1',
        receiverId: 'user-2',
        sdp: largeSignal,
      });
      expect(callSignalResult.success).toBe(false);
    });
  });
});
