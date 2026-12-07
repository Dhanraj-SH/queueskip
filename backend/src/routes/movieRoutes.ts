import { Router } from "express";
import { getMovie, getMovieList, searchMovies } from "../controller/movieController";
import { searchRateLimit } from "../middleware/searchRateLimit";
import { listReviews } from "../controller/reviewController";

const router = Router();

router.get("/", searchRateLimit, getMovieList);
router.get("/search", searchRateLimit, searchMovies);
router.get("/:id/reviews", listReviews);
router.get("/:id", getMovie);

export default router;