import { z } from 'zod';

export const createSkillExchangeSchema = z.object({
  recipientId: z.string().uuid('Valid recipient ID is required'),
  offeredSkillName: z.string().trim().min(1, 'Offered skill is required').max(100),
  requestedSkillName: z.string().trim().min(1, 'Requested skill is required').max(100),
  objectives: z.string().trim().min(5, 'Please describe your learning objectives (min 5 characters)').max(1000),
  proposedStartTime: z.string().datetime('Valid ISO date/time is required'),
  durationMinutes: z.number().int().min(15).max(240),
  notes: z.string().trim().max(1000).optional(),
});

export const counterProposeExchangeSchema = z.object({
  counterStartTime: z.string().datetime('Valid ISO date/time is required'),
  counterDurationMinutes: z.number().int().min(15).max(240),
  counterNotes: z.string().trim().max(1000).optional(),
});
