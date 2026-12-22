import { z } from 'zod';

export const createMilestoneSchema = z.object({
  title: z.string().trim().min(2, 'Milestone title must be at least 2 characters').max(200),
  description: z.string().trim().max(1000).optional(),
  learningGoalId: z.string().uuid().optional(),
  skillName: z.string().trim().max(100).optional(),
});

export const updateMilestoneSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(1000).optional(),
  status: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED']).optional(),
});

export const upsertSessionOutcomeSchema = z.object({
  topicsCovered: z.string().trim().min(2, 'Please list topics covered').max(2000),
  completedObjectives: z.string().trim().max(2000).optional(),
  unfinishedObjectives: z.string().trim().max(2000).optional(),
  reflection: z.string().trim().max(2000).optional(),
  nextSteps: z.string().trim().max(2000).optional(),
  privateNotes: z.string().trim().max(2000).optional(),
});

const ratingField = z.number().int().min(1).max(5);

export const submitSessionFeedbackSchema = z.object({
  revieweeId: z.string().uuid('Valid participant ID is required'),
  clarityRating: ratingField,
  preparationRating: ratingField,
  communicationRating: ratingField,
  collaborationRating: ratingField,
  overallRating: ratingField,
  comment: z.string().trim().max(1500).optional(),
});
