import { Router } from 'express';
import { holdSeats, releaseHold } from '../controller/holdController';
import { authenticate, requireVerified } from '../middleware/authMiddleware';
import { rateLimit } from '../middleware/rateLimit';

const router = Router();

router.post('/', authenticate, requireVerified, rateLimit({ name: 'hold', limit: 10, windowSeconds: 60, byUser: true }), holdSeats);
router.delete('/:holdId', authenticate, releaseHold);

export default router;
