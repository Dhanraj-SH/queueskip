import mongoose from 'mongoose';
import { deleteMyReview, listReviews, upsertReview } from "../repositories/reviewRepositories";
import { AppError } from '../utils/appError';
import { ListReviewQuery, SaveMyReviewData } from "../validators/review";

export const listReviewsService = async (movieId: string, query: ListReviewQuery) => {
    return await listReviews(movieId, query);
};

export const saveMyReviewService = async (movieId: string, userId: string, userName: string, reviewData: SaveMyReviewData) => {
    const session = await mongoose.startSession();

    try {
        const result = await session.withTransaction(() =>
            upsertReview(movieId, userId, userName, reviewData, session),
        );

        if (!result) {
            throw new AppError('Movie not found', 404);
        }

        return result;
    } finally {
        await session.endSession();
    }
};

export const deleteMyReviewService = async (movieId: string, userId: string) => {
    const session = await mongoose.startSession();

    try {
        const review = await session.withTransaction(() =>
            deleteMyReview(movieId, userId, session),
        );

        if (!review) {
            throw new AppError('Review not found', 404);
        }

        return review;
    } finally {
        await session.endSession();
    }
};