import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createReportSchema,
  updateReportStatusSchema,
  updatePrivacySettingsSchema,
  deleteAccountSchema,
} from '../validations/trust.validation.js';
import {
  handleSubmitReport,
  handleListMyReports,
  handleListModerationReports,
  handleUpdateModerationReport,
  handleGetPrivacySettings,
  handleUpdatePrivacySettings,
  handleDeleteMyAccount,
} from '../controllers/trust.controller.js';

const router = Router();

const reportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 100 : 15,
  standardHeaders: true,
  legacyHeaders: false,
});

router.use(requireAuth);

router.post('/reports', requireVerifiedEmail, reportLimiter, validateBody(createReportSchema), handleSubmitReport);
router.get('/reports/me', requireVerifiedEmail, handleListMyReports);

router.get('/moderation/reports', requireVerifiedEmail, handleListModerationReports);
router.patch(
  '/moderation/reports/:reportId',
  requireVerifiedEmail,
  validateBody(updateReportStatusSchema),
  handleUpdateModerationReport
);

router.get('/privacy', handleGetPrivacySettings);
router.put('/privacy', validateBody(updatePrivacySettingsSchema), handleUpdatePrivacySettings);
router.post('/account/delete', validateBody(deleteAccountSchema), handleDeleteMyAccount);

export const trustRoutes = router;
