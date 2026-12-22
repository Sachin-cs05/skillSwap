import { z } from 'zod';

const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const availabilitySlotInputSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: z.string().regex(TIME_HHMM_REGEX, 'Start time must be in HH:mm format'),
    endTime: z.string().regex(TIME_HHMM_REGEX, 'End time must be in HH:mm format'),
    isEnabled: z.boolean().default(true),
  })
  .refine((slot) => slot.startTime !== slot.endTime, {
    message: 'Start time and end time cannot be identical',
  });

export const updateAvailabilitySchema = z.object({
  timezone: z.string().trim().min(1).max(64),
  preferredSessionMinutes: z.number().int().min(15).max(240).default(60),
  slots: z.array(availabilitySlotInputSchema).max(35),
});
