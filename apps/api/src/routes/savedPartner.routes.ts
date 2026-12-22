import { Router } from 'express';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { savePartnerSchema } from '../validations/connection.validation.js';
import {
  handleSavePartner,
  handleRemoveSavedPartner,
  handleGetSavedPartners,
} from '../controllers/connection.controller.js';

const router = Router();

router.use(requireAuth, requireVerifiedEmail);

router.post('/:studentId', validateBody(savePartnerSchema), handleSavePartner);
router.delete('/:studentId', handleRemoveSavedPartner);
router.get('/', handleGetSavedPartners);

export const savedPartnerRoutes = router;
