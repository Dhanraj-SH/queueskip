import { RequestHandler } from "express";
import { listReviewsService } from "../service/reviewService";
import { validateObjectId } from "../validators/common";
import { listReviewQuerySchema } from "../validators/review";

export const listReviews: RequestHandler = async (req, res, next): Promise<void> => {
    try{
        const result = await listReviewsService( validateObjectId.parse(req.params.id), listReviewQuerySchema.parse(req.query), );

        res.status(200).json(result);
    } catch(error) {
        next(error);
    }
};