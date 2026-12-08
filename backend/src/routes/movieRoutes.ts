import { Router } from "express";
import { getMovie, getMovieList, searchMovies } from "../controller/movieController";
import { searchRateLimit } from "../middleware/searchRateLimit";
import { listReviews, saveMyReview } from "../controller/reviewController";
import { authenticate, requireVerified } from "../middleware/authMiddleware";

const router = Router();

router.get("/", searchRateLimit, getMovieList);
router.get("/search", searchRateLimit, searchMovies);
router.get("/:id/reviews", listReviews);
router.put("/:id/reviews/me", authenticate, requireVerified, saveMyReview);
router.get("/:id", getMovie);

export default router;