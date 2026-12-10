import { Router } from 'express';
import { voteReviewHelpful } from '../controller/reviewController';
import { authenticate, requireVerified } from '../middleware/authMiddleware';

const router = Router();

router.post('/:id/helpful', authenticate, requireVerified, voteReviewHelpful);

export default router;
