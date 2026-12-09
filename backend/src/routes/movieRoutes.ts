import { Router } from "express";
import { getMovie, getMovieList, searchMovies } from "../controller/movieController";
import { searchRateLimit } from "../middleware/searchRateLimit";
import { deleteMyReview, listReviews, saveMyReview } from "../controller/reviewController";
import { authenticate, requireVerified } from "../middleware/authMiddleware";

const router = Router();

router.get("/", searchRateLimit, getMovieList);
router.get("/search", searchRateLimit, searchMovies);
router.get("/:id/reviews", listReviews);
router.put("/:id/reviews/me", authenticate, requireVerified, saveMyReview);
router.delete("/:id/reviews/me", authenticate, deleteMyReview);
router.get("/:id", getMovie);

export default router;