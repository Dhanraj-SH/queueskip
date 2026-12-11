import { Router } from "express";
import { getMovie, getMovieList, searchMovies } from "../controller/movieController";
import { searchRateLimit } from "../middleware/searchRateLimit";
import { deleteMyReview, listReviews, saveMyReview } from "../controller/reviewController";
import { authenticate, requireVerified } from "../middleware/authMiddleware";
import { listShowsForMovie } from "../controller/venueController";
import { getSimilarMovies } from "../controller/recommendationController";
import { rateLimit } from "../middleware/rateLimit";

const router = Router();

router.get("/", searchRateLimit, getMovieList);
router.get("/search", searchRateLimit, searchMovies);
router.get("/:id/shows", listShowsForMovie);
router.get("/:id/similar", getSimilarMovies);
router.get("/:id/reviews", listReviews);
router.put("/:id/reviews/me", authenticate, requireVerified, rateLimit({ name: 'review-write', limit: 10, windowSeconds: 3600, byUser: true }), saveMyReview);
router.delete("/:id/reviews/me", authenticate, deleteMyReview);
router.get("/:id", getMovie);

export default router;