import type { RequestHandler } from 'express';
import { z } from 'zod';
import { requireUserId } from '../middleware/authMiddleware';
import { createSeatHold, releaseSeatHold } from '../service/holdService';
import { AppError } from '../utils/appError';
import { limits } from '../utils/constants';
import { validateObjectId } from '../validators/common';

const holdSchema = z.object({
    showId: validateObjectId,
    seatIds: z.array(validateObjectId).min(1).max(limits.hold.maxSeatsPerHold),
}).strict().refine((value) => new Set(value.seatIds).size === value.seatIds.length);

export const holdSeats: RequestHandler = async (req, res, next) => {
    try {
        const { showId, seatIds } = holdSchema.parse(req.body);
        const hold = await createSeatHold(requireUserId(req), showId, seatIds);
        res.status(201).json({ data: { holdId: hold.holdId, expiresAt: hold.expiresAt } });
    } catch (error) {
        next(error);
    }
};

export const releaseHold: RequestHandler = async (req, res, next) => {
    try {
        const holdId = z.string().uuid().parse(req.params.holdId);
        const released = await releaseSeatHold(holdId, requireUserId(req));
        if (!released) throw new AppError('Hold not found', 404);
        res.json({ data: { released: true } });
    } catch (error) {
        next(error);
    }
};
