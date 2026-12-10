import { Router } from 'express';
import { reportReview, voteReviewHelpful } from '../controller/reviewController';
import { authenticate, requireVerified } from '../middleware/authMiddleware';

const router = Router();

router.post('/:id/helpful', authenticate, requireVerified, voteReviewHelpful);
router.post('/:id/report', authenticate, requireVerified, reportReview);

export default router;
