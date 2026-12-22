import { Router } from 'express';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import { handleGlobalSearch } from '../controllers/search.controller.js';

const router = Router();

// Search requires authentication and verified email to enforce privacy and permissions
router.use(requireAuth, requireVerifiedEmail);

router.get('/', handleGlobalSearch);

export const searchRoutes = router;
