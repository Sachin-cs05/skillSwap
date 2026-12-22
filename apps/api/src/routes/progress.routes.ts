import { Router } from 'express';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createMilestoneSchema,
  updateMilestoneSchema,
  upsertSessionOutcomeSchema,
  submitSessionFeedbackSchema,
} from '../validations/progress.validation.js';
import {
  handleGetProgressSummary,
  handleCreateMilestone,
  handleUpdateMilestone,
  handleDeleteMilestone,
  handleGetSessionOutcome,
  handleUpsertSessionOutcome,
  handleGetSessionFeedback,
  handleSubmitSessionFeedback,
} from '../controllers/progress.controller.js';

const router = Router();

router.use(requireAuth, requireVerifiedEmail);

router.get('/summary', handleGetProgressSummary);
router.post('/milestones', validateBody(createMilestoneSchema), handleCreateMilestone);
router.patch('/milestones/:milestoneId', validateBody(updateMilestoneSchema), handleUpdateMilestone);
router.delete('/milestones/:milestoneId', handleDeleteMilestone);

router.get('/sessions/:sessionId/outcomes', handleGetSessionOutcome);
router.put('/sessions/:sessionId/outcomes', validateBody(upsertSessionOutcomeSchema), handleUpsertSessionOutcome);

router.get('/sessions/:sessionId/feedback', handleGetSessionFeedback);
router.post('/sessions/:sessionId/feedback', validateBody(submitSessionFeedbackSchema), handleSubmitSessionFeedback);

export const progressRoutes = router;
