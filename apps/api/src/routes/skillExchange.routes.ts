import { Router } from 'express';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createSkillExchangeSchema,
  counterProposeExchangeSchema,
} from '../validations/skillExchange.validation.js';
import {
  handleCreateSkillExchange,
  handleListSkillExchanges,
  handleGetSkillExchange,
  handleAcceptSkillExchange,
  handleDeclineSkillExchange,
  handleCounterProposeSkillExchange,
  handleCancelSkillExchange,
} from '../controllers/skillExchange.controller.js';

const router = Router();

router.use(requireAuth, requireVerifiedEmail);

router.get('/', handleListSkillExchanges);
router.post('/', validateBody(createSkillExchangeSchema), handleCreateSkillExchange);
router.get('/:exchangeId', handleGetSkillExchange);
router.post('/:exchangeId/accept', handleAcceptSkillExchange);
router.post('/:exchangeId/decline', handleDeclineSkillExchange);
router.post('/:exchangeId/counter-propose', validateBody(counterProposeExchangeSchema), handleCounterProposeSkillExchange);
router.post('/:exchangeId/cancel', handleCancelSkillExchange);

export const skillExchangeRoutes = router;
