import { Router } from 'express';
import { getShow, getShowSeats } from '../controller/venueController';
import { scanTicket } from '../controller/orderController';
import { authenticate } from '../middleware/authMiddleware';
import { requireRole } from '../middleware/requireRole';
import { userRole } from '../utils/constants';

const router = Router();

router.get('/:id/seats', getShowSeats);
router.post('/:id/scan', authenticate, requireRole(userRole.admin, userRole.manager), scanTicket);
router.get('/:id', getShow);

export default router;
