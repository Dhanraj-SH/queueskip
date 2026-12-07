import Review from '../models/Review';
import type { ListReviewQuery } from '../validators/review';

export const listReviews = async (movieId: string, query: ListReviewQuery) => {
    const { page, limit, sort } = query;
    const filter = { movieId, status: 'VISIBLE' };
    const sortBy: Record<string, 1 | -1> = sort === 'helpful'
        ? { helpfulCount: -1 as const, createdAt: -1 as const, _id: 1 as const }
        : sort === 'rating'
            ? { rating: -1 as const, createdAt: -1 as const, _id: 1 as const }
            : { createdAt: -1 as const, _id: 1 as const };
    const skip = (page - 1) * limit;

    const [reviews, total] = await Promise.all([
        Review.find(filter)
            .select('_id movieId userName rating title body helpfulCount verifiedViewer createdAt updatedAt')
            .sort(sortBy)
            .skip(skip)
            .limit(limit)
            .lean(),
        Review.countDocuments(filter),
    ]);

    return {
        reviews,
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};