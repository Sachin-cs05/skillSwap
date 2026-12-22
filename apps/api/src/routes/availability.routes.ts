import { Router } from 'express';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { updateAvailabilitySchema } from '../validations/availability.validation.js';
import {
  handleGetMyAvailability,
  handleUpdateMyAvailability,
  handleGetAvailabilityOverlap,
} from '../controllers/availability.controller.js';

const router = Router();

router.use(requireAuth, requireVerifiedEmail);

router.get('/me', handleGetMyAvailability);
router.put('/me', validateBody(updateAvailabilitySchema), handleUpdateMyAvailability);
router.get('/overlap/:targetUserId', handleGetAvailabilityOverlap);

export const availabilityRoutes = router;
