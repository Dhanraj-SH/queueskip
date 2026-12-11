import type { RequestHandler } from 'express';
import { z } from 'zod';
import Movie from '../models/Movie';
import Order from '../models/Order';
import Refund from '../models/Refund';
import Show from '../models/Show';
import User from '../models/User';
import OutboxEvent from '../models/OutboxEvent';
import { AppError } from '../utils/appError';
import { validateObjectId } from '../validators/common';

export const getStats: RequestHandler = async (_req, res) => {
    const now = new Date();
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const [users, movies, showsToday, ordersByStatus, revenue] = await Promise.all([
        User.countDocuments({ status: { $ne: 'DELETED' } }),
        Movie.countDocuments(),
        Show.countDocuments({ startsAt: { $gte: dayStart, $lt: new Date(dayStart.getTime() + 86_400_000) } }),
        Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
        Order.aggregate([
            { $match: { status: { $in: ['PAID', 'CONFIRMED'] } } },
            { $group: { _id: null, totalMinor: { $sum: '$totalMinor' } } },
        ]),
    ]);
    res.json({
        data: {
            users,
            movies,
            showsToday,
            ordersByStatus: Object.fromEntries(ordersByStatus.map((row) => [row._id, row.count])),
            revenueMinor: revenue[0]?.totalMinor ?? 0,
        },
    });
};

export const listRefunds: RequestHandler = async (req, res, next) => {
    try {
        const status = z.enum(['PENDING', 'PROCESSING', 'FAILED', 'SUCCEEDED']).optional().parse(req.query.status);
        const page = z.coerce.number().int().positive().default(1).parse(req.query.page);
        const limit = z.coerce.number().int().positive().max(100).default(20).parse(req.query.limit);
        const filter = status ? { status } : {};
        const [refunds, total] = await Promise.all([
            Refund.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            Refund.countDocuments(filter),
        ]);
        res.json({ data: refunds, page, limit, total });
    } catch (error) {
        next(error);
    }
};

export const retryRefund: RequestHandler = async (req, res, next) => {
    try {
        const refundId = validateObjectId.parse(req.params.id);
        const refund = await Refund.findOneAndUpdate(
            { _id: refundId, status: 'FAILED' },
            { $set: { status: 'PENDING', lastError: null }, $inc: { attempts: 1 } },
            { returnDocument: 'after' },
        );
        if (!refund) throw new AppError('Failed refund not found', 404);
        await OutboxEvent.create({
            type: 'refund.retry',
            payload: { refundId: String(refund._id) },
        });
        res.json({ data: refund, message: 'Refund queued for retry' });
    } catch (error) {
        next(error);
    }
};
