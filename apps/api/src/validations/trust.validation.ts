import { z } from 'zod';

export const createReportSchema = z.object({
  targetType: z.enum(['PROFILE', 'MESSAGE', 'RESOURCE', 'STUDY_ROOM']),
  targetId: z.string().trim().min(1, 'Target ID is required').max(128),
  category: z.enum([
    'HARASSMENT',
    'SPAM',
    'IMPERSONATION',
    'INAPPROPRIATE_CONTENT',
    'PRIVACY',
    'OTHER',
  ]),
  description: z.string().trim().max(1000).optional(),
});

export const updateReportStatusSchema = z.object({
  status: z.enum(['PENDING', 'IN_REVIEW', 'RESOLVED', 'DISMISSED']),
  resolutionNotes: z.string().trim().max(1000).optional(),
});

export const updatePrivacySettingsSchema = z.object({
  discoverable: z.boolean(),
  showOnlineStatus: z.boolean(),
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Password is required to delete your account'),
  confirmation: z.literal('DELETE', {
    errorMap: () => ({ message: 'Please type DELETE to confirm account deletion' }),
  }),
});
