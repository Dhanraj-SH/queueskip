import { RequestHandler } from "express";
import { deleteMyReviewService, listReviewsService, reportReviewService, saveMyReviewService, toggleReviewHelpfulService } from "../service/reviewService";
import { validateObjectId } from "../validators/common";
import { listReviewQuerySchema, reportReviewSchema, saveMyReviewSchema } from "../validators/review";
import { requireUserId, requireUserName } from "../middleware/authMiddleware";

export const listReviews: RequestHandler = async (req, res, next): Promise<void> => {
    try{
        const result = await listReviewsService( validateObjectId.parse(req.params.id), listReviewQuerySchema.parse(req.query), );

        res.status(200).json(result);
    } catch(error) {
        next(error);
    }
};

export const saveMyReview: RequestHandler = async (req, res, next): Promise<void> => {
    try{
        const userId = requireUserId(req);
        const userName = requireUserName(req);
        const result = await saveMyReviewService(
            validateObjectId.parse(req.params.id),
            userId,
            userName,
            saveMyReviewSchema.parse(req.body),
        );

        res.status(result.created ? 201 : 200).json({ review: result.review });
    } catch(error) {
        next(error);
    }
};

export const deleteMyReview: RequestHandler = async (req, res, next): Promise<void> => {
    try {
        const review = await deleteMyReviewService(
            validateObjectId.parse(req.params.id),
            requireUserId(req),
        );

        res.status(200).json({ review });
    } catch (error) {
        next(error);
    }
};

export const voteReviewHelpful: RequestHandler = async (req, res, next): Promise<void> => {
    try {
        const result = await toggleReviewHelpfulService(
            validateObjectId.parse(req.params.id),
            requireUserId(req),
        );

        res.status(200).json(result);
    } catch (error) {
        next(error);
    }
};

export const reportReview: RequestHandler = async (req, res, next): Promise<void> => {
    try {
        const result = await reportReviewService(
            validateObjectId.parse(req.params.id),
            requireUserId(req),
            reportReviewSchema.parse(req.body),
        );

        res.status(201).json(result);
    } catch (error) {
        next(error);
    }
};