import mongoose from 'mongoose';
import { deleteMyReview, listReviews, reportReview, toggleReviewHelpful, upsertReview } from "../repositories/reviewRepositories";
import type { UpsertReviewResult } from '../repositories/reviewRepositories';
import { AppError } from '../utils/appError';
import { ListReviewQuery, ReportReviewData, SaveMyReviewData } from "../validators/review";
import Show from '../models/Show';
import Order from '../models/Order';
import UserMovieSignal from '../models/UserMovieSignal';

export const listReviewsService = async (movieId: string, query: ListReviewQuery) => {
    return await listReviews(movieId, query);
};

export const saveMyReviewService = async (movieId: string, userId: string, userName: string, reviewData: SaveMyReviewData) => {
    const session = await mongoose.startSession();

    try {
        const confirmedOrders = await Order.find({ userId, status: 'CONFIRMED' }).select('showId').lean();
        const verifiedViewer = confirmedOrders.length > 0 && Boolean(await Show.exists({
            _id: { $in: confirmedOrders.map((order) => order.showId) },
            movieId,
            startsAt: { $lte: new Date() },
        }));
        const result = await session.withTransaction<UpsertReviewResult | null>(() =>
            upsertReview(movieId, userId, userName, reviewData, verifiedViewer, session),
        );

        if (!result) {
            throw new AppError('Movie not found', 404);
        }

        const signal = reviewData.rating >= 8
            ? { type: 'RATED_HIGH', weight: 4 }
            : reviewData.rating <= 4
                ? { type: 'RATED_LOW', weight: -3 }
                : null;
        const signalId = `REVIEW:${result.review._id}`;
        const recordSignal = signal
            ? UserMovieSignal.updateOne(
                { userId, signalId },
                { $set: { movieId, type: signal.type, weight: signal.weight } },
                { upsert: true },
            )
            : UserMovieSignal.deleteOne({ userId, signalId });
        void recordSignal.catch((error: unknown) => console.error('Could not record review recommendation signal:', error));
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

export const toggleReviewHelpfulService = async (reviewId: string, userId: string) => {
    const session = await mongoose.startSession();

    try {
        const result = await session.withTransaction(() =>
            toggleReviewHelpful(reviewId, userId, session),
        );

        if (result === 'not-found') {
            throw new AppError('Review not found', 404);
        }

        return result;
    } finally {
        await session.endSession();
    }
};

export const reportReviewService = async (
    reviewId: string,
    userId: string,
    reportData: ReportReviewData,
) => {
    const session = await mongoose.startSession();

    try {
        const result = await session.withTransaction(() =>
            reportReview(reviewId, userId, reportData, session),
        );

        if (result === 'not-found') {
            throw new AppError('Review not found', 404);
        }

        if (result === 'own-review') {
            throw new AppError('You cannot report your own review', 400);
        }

        if (result === 'already-reported') {
            throw new AppError('You have already reported this review', 409);
        }

        return result;
    } finally {
        await session.endSession();
    }
};