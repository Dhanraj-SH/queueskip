import { listReviews } from "../repositories/reviewRepositories";
import { ListReviewQuery } from "../validators/review";

export const listReviewsService = async (movieId: string, query: ListReviewQuery) => {
    return await listReviews(movieId, query);
};