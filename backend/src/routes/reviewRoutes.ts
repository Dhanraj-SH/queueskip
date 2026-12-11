import { Router } from 'express';
import { reportReview, voteReviewHelpful } from '../controller/reviewController';
import { authenticate, requireVerified } from '../middleware/authMiddleware';
import { rateLimit } from '../middleware/rateLimit';

const router = Router();

router.post('/:id/helpful', authenticate, requireVerified, rateLimit({ name: 'review-helpful', limit: 30, windowSeconds: 3600, byUser: true }), voteReviewHelpful);
router.post('/:id/report', authenticate, requireVerified, rateLimit({ name: 'review-report', limit: 10, windowSeconds: 3600, byUser: true }), reportReview);

export default router;
