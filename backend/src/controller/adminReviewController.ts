import type { RequestHandler } from 'express';
import mongoose from 'mongoose';
import Review from '../models/Review';
import ReviewReport from '../models/ReviewReport';
import ReviewVote from '../models/ReviewVote';
import Movie from '../models/Movie';
import { validateObjectId } from '../validators/common';
import { z } from 'zod';
import { AppError } from '../utils/appError';

export const listReportedReviews: RequestHandler = async (_req, res) => {
    const reviews = await Review.find({ reportCount: { $gt: 0 } })
        .sort({ reportCount: -1, updatedAt: -1 })
        .lean();
    res.json({ data: reviews, page: 1, limit: reviews.length, total: reviews.length });
};

export const moderateReview: RequestHandler = async (req, res, next) => {
    try {
        const reviewId = validateObjectId.parse(req.params.id);
        const { status } = z.object({ status: z.enum(['HIDDEN', 'VISIBLE']) }).parse(req.body);
        const review = await Review.findByIdAndUpdate(reviewId, { $set: { status } }, { new: true });
        if (!review) throw new AppError('Review not found', 404);
        await ReviewReport.updateMany({ reviewId, status: 'OPEN' }, { $set: { status: 'RESOLVED' } });
        res.json({ data: review, message: 'Review moderated' });
    } catch (error) {
        next(error);
    }
};

export const deleteReview: RequestHandler = async (req, res, next) => {
    const session = await mongoose.startSession();
    try {
        const reviewId = validateObjectId.parse(req.params.id);
        const deleted = await session.withTransaction(async () => {
            const review = await Review.findById(reviewId).session(session);
            if (!review) return null;
            await Movie.updateOne(
                { _id: review.movieId },
                [
                    {
                        $set: {
                            ratingSum: { $max: [{ $subtract: ['$ratingSum', review.rating] }, 0] },
                            ratingCount: { $max: [{ $subtract: ['$ratingCount', 1] }, 0] },
                        },
                    },
                    {
                        $set: {
                            ratingAvg: {
                                $cond: [
                                    { $gt: ['$ratingCount', 0] },
                                    { $divide: ['$ratingSum', '$ratingCount'] },
                                    0,
                                ],
                            },
                        },
                    },
                ],
                { session },
            );
            await ReviewReport.deleteMany({ reviewId }, { session });
            await ReviewVote.deleteMany({ reviewId }, { session });
            await review.deleteOne({ session });
            return review;
        });
        if (!deleted) throw new AppError('Review not found', 404);
        res.json({ data: deleted, message: 'Review deleted' });
    } catch (error) {
        next(error);
    } finally {
        await session.endSession();
    }
};
