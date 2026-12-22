import { Router } from 'express';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth.js';
import { validateQuery } from '../middleware/validate.js';
import { searchStudentsQuerySchema } from '../validations/connection.validation.js';
import {
  handleSearchStudents,
  handleGetStudentDetails,
} from '../controllers/discovery.controller.js';

const router = Router();

router.use(requireAuth, requireVerifiedEmail);

router.get('/', validateQuery(searchStudentsQuerySchema), handleSearchStudents);
router.get('/:studentId', handleGetStudentDetails);

export const studentRoutes = router;
