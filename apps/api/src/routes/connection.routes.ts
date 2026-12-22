import { Router } from 'express';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { sendRequestSchema } from '../validations/connection.validation.js';
import {
  handleSendRequest,
  handleGetIncomingRequests,
  handleGetOutgoingRequests,
  handleAcceptRequest,
  handleDeclineRequest,
  handleCancelRequest,
  handleGetConnections,
  handleRemoveConnection,
} from '../controllers/connection.controller.js';

const router = Router();

router.use(requireAuth, requireVerifiedEmail);

router.post('/requests', validateBody(sendRequestSchema), handleSendRequest);
router.get('/requests/incoming', handleGetIncomingRequests);
router.get('/requests/outgoing', handleGetOutgoingRequests);
router.post('/requests/:requestId/accept', handleAcceptRequest);
router.post('/requests/:requestId/decline', handleDeclineRequest);
router.delete('/requests/:requestId', handleCancelRequest);

router.get('/', handleGetConnections);
router.delete('/:connectionId', handleRemoveConnection);

export const connectionRoutes = router;
