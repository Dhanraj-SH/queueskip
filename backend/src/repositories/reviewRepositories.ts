import type { ClientSession, HydratedDocument } from 'mongoose';
import Movie from '../models/Movie';
import Review, { type ReviewRecord } from '../models/Review';
import ReviewReport from '../models/ReviewReport';
import ReviewVote from '../models/ReviewVote';
import type { ListReviewQuery, SaveMyReviewData } from '../validators/review';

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

export type UpsertReviewResult = {
    review: HydratedDocument<ReviewRecord>;
    created: boolean;
};

export const upsertReview = async (
    movieId: string,
    userId: string,
    userName: string,
    reviewData: SaveMyReviewData,
    verifiedViewer: boolean,
    session: ClientSession,
): Promise<UpsertReviewResult | null> => {
    const movieExists = await Movie.exists({ _id: movieId }).session(session);

    if (!movieExists) {
        return null;
    }

    const filter = { movieId, userId };
    const existingReview = await Review.findOne(filter).session(session);
    const setFields: Record<string, unknown> = {
        rating: reviewData.rating,
        userName,
        verifiedViewer,
    };
    const unsetFields: Record<string, 1> = {};

    if (reviewData.title === undefined) {
        unsetFields.title = 1;
    } else {
        setFields.title = reviewData.title;
    }

    if (reviewData.body === undefined) {
        unsetFields.body = 1;
    } else {
        setFields.body = reviewData.body;
    }

    const update = {
        $set: setFields,
        $setOnInsert: {
            movieId,
            userId,
            status: 'VISIBLE',
        },
        ...(Object.keys(unsetFields).length > 0 ? { $unset: unsetFields } : {}),
    };

    const review = await Review.findOneAndUpdate(filter, update, {
        returnDocument: 'after',
        runValidators: true,
        upsert: true,
        session,
    });

    if (!review) {
        throw new Error('Review upsert did not return the saved review');
    }

    const ratingDelta = reviewData.rating - (existingReview?.rating ?? 0);
    const countDelta = existingReview ? 0 : 1;

    if (ratingDelta !== 0 || countDelta !== 0) {
        const ratingUpdate = await Movie.updateOne(
            { _id: movieId },
            [
                {
                    $set: {
                        ratingSum: {
                            $add: [{ $ifNull: ['$ratingSum', 0] }, ratingDelta],
                        },
                        ratingCount: {
                            $add: [{ $ifNull: ['$ratingCount', 0] }, countDelta],
                        },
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

        if (ratingUpdate.matchedCount !== 1) {
            throw new Error('Movie rating totals could not be updated');
        }
    }

    return {
        review,
        created: !existingReview,
    };
};

export const deleteMyReview = async ( movieId: string, userId: string, session: ClientSession ) => {
    const review = await Review.findOne({ movieId, userId }).session(session);

    if (!review) {
        return null;
    }

    const ratingUpdate = await Movie.updateOne(
        { _id: movieId },
        [
            {
                $set: {
                    ratingSum: {
                        $subtract: [{ $ifNull: ['$ratingSum', 0] }, review.rating],
                    },
                    ratingCount: {
                        $subtract: [{ $ifNull: ['$ratingCount', 0] }, 1],
                    },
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

    if (ratingUpdate.matchedCount !== 1) {
        throw new Error('Movie rating totals could not be updated while deleting review');
    }

    await ReviewVote.deleteMany({ reviewId: review._id }, { session });
    await ReviewReport.deleteMany({ reviewId: review._id }, { session });

    const deletedReview = await Review.findOneAndDelete(
        { _id: review._id, movieId, userId },
        { session },
    );

    if (!deletedReview) {
        throw new Error('Review disappeared while deleting it');
    }

    return deletedReview;
};

export type ToggleReviewHelpfulResult = {
    voted: boolean;
    helpfulCount: number;
};

export const toggleReviewHelpful = async (
    reviewId: string,
    userId: string,
    session: ClientSession,
): Promise<ToggleReviewHelpfulResult | 'not-found'> => {
    const review = await Review.findById(reviewId).session(session);

    if (!review) {
        return 'not-found';
    }

    const existingVote = await ReviewVote.findOne({
        reviewId: review._id,
        userId,
    }).session(session);

    let delta: -1 | 1;
    let voted: boolean;

    if (existingVote) {
        await ReviewVote.deleteOne({
            _id: existingVote._id,
            reviewId: review._id,
            userId,
        }).session(session);
        delta = -1;
        voted = false;
    } else {
        await ReviewVote.create(
            [{ reviewId: review._id, userId }],
            { session },
        );
        delta = 1;
        voted = true;
    }

    const updatedReview = await Review.findByIdAndUpdate(
        review._id,
        { $inc: { helpfulCount: delta } },
        { returnDocument: 'after', runValidators: true, session },
    );

    if (!updatedReview) {
        throw new Error('Review disappeared while toggling helpful vote');
    }

    return {
        voted,
        helpfulCount: updatedReview.helpfulCount,
    };
};

export type ReportReviewResult = {
    report: NonNullable<Awaited<ReturnType<typeof ReviewReport.create>>>;
    reportCount: number;
};

export const reportReview = async (
    reviewId: string,
    userId: string,
    reportData: import('../validators/review').ReportReviewData,
    session: ClientSession,
): Promise<ReportReviewResult | 'not-found' | 'own-review' | 'already-reported'> => {
    const review = await Review.findById(reviewId).session(session);

    if (!review) {
        return 'not-found';
    }

    if (review.userId.toString() === userId) {
        return 'own-review';
    }

    const existingReport = await ReviewReport.findOne({
        reviewId: review._id,
        userId,
    }).session(session);

    if (existingReport) {
        return 'already-reported';
    }

    const report = await ReviewReport.create(
        {
            reviewId: review._id,
            userId,
            reason: reportData.reason,
            ...(reportData.note !== undefined ? { note: reportData.note } : {}),
            status: 'OPEN',
        },
        { session },
    );

    const updatedReview = await Review.findByIdAndUpdate(
        review._id,
        { $inc: { reportCount: 1 } },
        { returnDocument: 'after', runValidators: true, session },
    );

    if (!updatedReview) {
        throw new Error('Review disappeared while submitting report');
    }

    return {
        report,
        reportCount: updatedReview.reportCount,
    };
};