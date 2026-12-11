import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import {
    addToWatchlist,
    checkWatchlistStatus,
    getWatchlist,
    removeFromWatchlist,
} from '../controller/watchlistController';

const router = Router();

router.get('/', authenticate, getWatchlist);
router.post('/', authenticate, addToWatchlist);
router.get('/:movieId/status', authenticate, checkWatchlistStatus);
router.delete('/:movieId', authenticate, removeFromWatchlist);

export default router;
