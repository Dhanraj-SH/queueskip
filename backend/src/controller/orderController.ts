import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import QRCode from 'qrcode';
import { requireUserId } from '../middleware/authMiddleware';
import IdempotencyKey from '../models/IdempotencyKey';
import Movie from '../models/Movie';
import Order from '../models/Order';
import Coupon from '../models/Coupon';
import CouponRedemption from '../models/CouponRedemption';
import OutboxEvent from '../models/OutboxEvent';
import Payment from '../models/Payment';
import Screen from '../models/Screen';
import Show from '../models/Show';
import ShowSeat from '../models/ShowSeat';
import Theatre from '../models/Theatre';
import Ticket from '../models/Ticket';
import Refund from '../models/Refund';
import UserMovieSignal from '../models/UserMovieSignal';
import User from '../models/User';
import { extendSeatHold, getSeatHold, releaseSeatHold } from '../service/holdService';
import { AppError } from '../utils/appError';
import { userRole } from '../utils/constants';
import { validateObjectId } from '../validators/common';

const pageSchema = z.object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
});

const publicOrder = (order: mongoose.Document) => order;

export const createOrder: RequestHandler = async (req, res, next) => {
    const userId = requireUserId(req);
    const key = z.string().min(8).max(64).parse(req.get('Idempotency-Key'));
    const { holdId } = z.object({ holdId: z.string().uuid() }).strict().parse(req.body);
    const requestHash = createHash('sha256').update(JSON.stringify({ holdId })).digest('hex');
    let idempotencyId: mongoose.Types.ObjectId | null = null;
    try {
        const existing = await IdempotencyKey.findOne({ userId, key });
        if (existing) {
            if (existing.requestHash !== requestHash) throw new AppError('Idempotency key was already used with a different request', 422);
            if (existing.status === 'COMPLETED') {
                res.status(201).json(existing.response);
                return;
            }
            throw new AppError('An identical request is still processing', 409);
        }
        const [idempotency] = await IdempotencyKey.create([{
            userId,
            key,
            requestHash,
            expireAt: new Date(Date.now() + 24 * 60 * 60_000),
        }]);
        if (!idempotency) throw new AppError('Could not reserve idempotency key', 500);
        idempotencyId = idempotency._id;

        const hold = await getSeatHold(holdId);
        if (!hold || hold.userId !== userId) throw new AppError('HOLD_EXPIRED', 410);
        if (!(await extendSeatHold(holdId, 600))) throw new AppError('HOLD_EXPIRED', 410);
        const session = await mongoose.startSession();
        let responseData: { data: unknown };
        try {
            responseData = await session.withTransaction(async () => {
                const show = await Show.findById(hold.showId).session(session);
                if (!show || show.startsAt <= new Date() || !['SCHEDULED', 'ON_SALE'].includes(show.status)) {
                    throw new AppError('HOLD_EXPIRED', 410);
                }
                const seats = await ShowSeat.find({
                    _id: { $in: hold.seatIds },
                    showId: show._id,
                    status: 'AVAILABLE',
                }).session(session).lean();
                if (seats.length !== hold.seatIds.length) throw new AppError('SEATS_TAKEN', 409);
                const [movie, theatre, screen] = await Promise.all([
                    Movie.findById(show.movieId).select('title').session(session).lean(),
                    Theatre.findById(show.theatreId).select('name').session(session).lean(),
                    Screen.findById(show.screenId).select('name').session(session).lean(),
                ]);
                if (!movie || !theatre || !screen) throw new AppError('Show configuration is incomplete', 500);
                const subtotalMinor = seats.reduce((sum, seat) => sum + seat.priceMinor, 0);
                const feeMinor = seats.length * 300;
                const expiresAt = new Date(Date.now() + 10 * 60_000);
                const [order] = await Order.create([{
                    userId,
                    showId: show._id,
                    holdId,
                    items: seats.map((seat) => ({
                        showSeatId: seat._id,
                        seatLabel: seat.seatLabel,
                        priceMinor: seat.priceMinor,
                    })),
                    snapshot: {
                        movieTitle: movie.title,
                        theatreName: theatre.name,
                        screenName: screen.name,
                        startsAt: show.startsAt,
                    },
                    subtotalMinor,
                    feeMinor,
                    discountMinor: 0,
                    totalMinor: subtotalMinor + feeMinor,
                    status: 'PENDING_PAYMENT',
                    expiresAt,
                    history: [{ status: 'PENDING_PAYMENT', at: new Date(), note: 'Order created' }],
                }], { session });
                if (!order) throw new AppError('Order creation failed', 500);
                await OutboxEvent.create([{
                    type: 'order.created',
                    payload: { orderId: String(order._id), expiresAt: expiresAt.toISOString() },
                    availableAt: expiresAt,
                }], { session });
                return { data: order };
            });
        } finally {
            await session.endSession();
        }
        await IdempotencyKey.updateOne(
            { _id: idempotencyId },
            { $set: { status: 'COMPLETED', response: responseData } },
        );
        res.status(201).json(responseData);
    } catch (error) {
        if (idempotencyId) await IdempotencyKey.deleteOne({ _id: idempotencyId, status: 'PROCESSING' });
        if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) {
            const existing = await IdempotencyKey.findOne({ userId, key });
            if (existing?.requestHash === requestHash && existing.status === 'COMPLETED') {
                res.status(201).json(existing.response);
                return;
            }
            next(new AppError('An identical request is still processing', 409));
            return;
        }
        next(error);
    }
};

export const listMyOrders: RequestHandler = async (req, res, next) => {
    try {
        const { page, limit } = pageSchema.parse(req.query);
        const userId = requireUserId(req);
        const [orders, total] = await Promise.all([
            Order.find({ userId }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            Order.countDocuments({ userId }),
        ]);
        res.json({ data: orders, page, limit, total });
    } catch (error) {
        next(error);
    }
};

export const getMyOrder: RequestHandler = async (req, res, next) => {
    try {
        const orderId = validateObjectId.parse(req.params.id);
        const order = await Order.findOne({ _id: orderId, userId: requireUserId(req) });
        if (!order) throw new AppError('Order not found', 404);
        res.json({ data: order });
    } catch (error) {
        next(error);
    }
};

export const cancelMyOrder: RequestHandler = async (req, res, next) => {
    const session = await mongoose.startSession();
    try {
        const orderId = validateObjectId.parse(req.params.id);
        const order = await session.withTransaction(async () => {
            const current = await Order.findOne({ _id: orderId, userId: requireUserId(req), status: 'PENDING_PAYMENT' }).session(session);
            if (!current) return null;
            current.status = 'CANCELLED';
            current.history.push({ status: 'CANCELLED', at: new Date(), note: 'Cancelled by user' });
            await current.save({ session });
            if (current.couponId) {
                const redemption = await CouponRedemption.findOneAndUpdate(
                    { orderId: current._id, couponId: current.couponId, isActive: true },
                    { $set: { isActive: false, status: 'RELEASED' } },
                    { session },
                );
                if (redemption) {
                    await Coupon.updateOne({ _id: current.couponId, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } }, { session });
                }
            }
            return current;
        });
        if (!order) throw new AppError('Order cannot be cancelled', 409);
        await releaseSeatHold(order.holdId, String(order.userId));
        res.json({ data: order });
    } catch (error) {
        next(error);
    } finally {
        await session.endSession();
    }
};

export const payOrder: RequestHandler = async (req, res, next) => {
    const session = await mongoose.startSession();
    try {
        const orderId = validateObjectId.parse(req.params.id);
        const userId = requireUserId(req);
        const result = await session.withTransaction(async () => {
            const order = await Order.findOne({ _id: orderId, userId }).session(session);
            if (!order) throw new AppError('Order not found', 404);
            if (order.status === 'PAID' || order.status === 'CONFIRMED') return { order, alreadyHandled: true };
            if (order.status !== 'PENDING_PAYMENT' || order.expiresAt <= new Date()) {
                throw new AppError('Order payment window expired', 409);
            }
            const hold = await getSeatHold(order.holdId);
            if (!hold || hold.userId !== userId) throw new AppError('HOLD_EXPIRED', 410);
            const [payment] = await Payment.create([{
                orderId: order._id,
                provider: 'FAKE',
                providerOrderId: `fake_${randomUUID()}`,
                providerPaymentId: `fake_pay_${randomUUID()}`,
                amountMinor: order.totalMinor,
                status: 'SUCCEEDED',
            }], { session });
            if (!payment) throw new AppError('Payment could not be created', 500);
            const seatIds = order.items.map((item) => item.showSeatId);
            const sold = await ShowSeat.updateMany(
                { _id: { $in: seatIds }, showId: order.showId, status: 'AVAILABLE' },
                { $set: { status: 'SOLD' } },
                { session },
            );
            if (sold.modifiedCount !== seatIds.length) throw new AppError('SEATS_TAKEN', 409);
            await Show.updateOne({ _id: order.showId }, { $inc: { 'seatCounts.sold': seatIds.length } }, { session });
            const paid = await Order.findOneAndUpdate(
                { _id: order._id, status: 'PENDING_PAYMENT' },
                { $set: { status: 'PAID' }, $push: { history: { status: 'PAID', at: new Date(), note: 'Fake payment confirmed' } } },
                { returnDocument: 'after', session },
            );
            if (!paid) throw new AppError('Order payment was already handled', 409);
            await OutboxEvent.create([{
                type: 'order.paid',
                payload: { orderId: String(order._id) },
            }], { session });
            if (order.couponId) {
                await CouponRedemption.updateOne(
                    { orderId: order._id, couponId: order.couponId, isActive: true },
                    { $set: { status: 'COMMITTED', isActive: false } },
                    { session },
                );
            }
            return { order: paid, alreadyHandled: false };
        });
        if (!result.alreadyHandled) await releaseSeatHold(result.order.holdId, String(result.order.userId));
        res.json({ data: result.order, message: result.alreadyHandled ? 'Payment already handled' : 'Payment successful' });
    } catch (error) {
        next(error);
    } finally {
        await session.endSession();
    }
};

export const listOrderTickets: RequestHandler = async (req, res, next) => {
    try {
        const orderId = validateObjectId.parse(req.params.id);
        const order = await Order.findOne({ _id: orderId, userId: requireUserId(req) }).select('status');
        if (!order) throw new AppError('Order not found', 404);
        if (!['PAID', 'CONFIRMED'].includes(order.status)) throw new AppError('Tickets are not available yet', 409);
        const tickets = await Ticket.find({ orderId }).sort({ seatLabel: 1 }).lean();
        const data = await Promise.all(tickets.map(async (ticket) => ({
            ...ticket,
            qrCodeDataUrl: await QRCode.toDataURL(ticket.ticketCode),
        })));
        res.json({ data });
    } catch (error) {
        next(error);
    }
};

export const scanTicket: RequestHandler = async (req, res, next) => {
    try {
        const showId = validateObjectId.parse(req.params.id);
        const { ticketCode } = z.object({ ticketCode: z.string().trim().min(8).max(100) }).strict().parse(req.body);
        const show = await Show.findById(showId).select('theatreId');
        if (!show) throw new AppError('Show not found', 404);
        if (req.userRole === userRole.manager && !(await Theatre.exists({ _id: show.theatreId, managerId: requireUserId(req) }))) {
            throw new AppError('You are not allowed to scan tickets for this show', 403);
        }
        const ticket = await Ticket.findOneAndUpdate(
            { ticketCode, showId, usedAt: null, cancelledAt: null },
            { $set: { usedAt: new Date(), usedByUserId: requireUserId(req) } },
            { returnDocument: 'after' },
        );
        if (!ticket) throw new AppError('Ticket is unknown, cancelled, or already used', 409);
        res.json({ data: ticket, message: 'Ticket accepted' });
    } catch (error) {
        next(error);
    }
};

export const listAdminOrders: RequestHandler = async (req, res, next) => {
    try {
        const { page, limit } = pageSchema.parse(req.query);
        const filters = z.object({
            status: z.string().optional(),
            userId: validateObjectId.optional(),
            showId: validateObjectId.optional(),
            from: z.coerce.date().optional(),
            to: z.coerce.date().optional(),
        }).parse(req.query);
        const filter: Record<string, unknown> = {};
        if (filters.status) filter.status = filters.status;
        if (filters.userId) filter.userId = filters.userId;
        if (filters.showId) filter.showId = filters.showId;
        if (filters.from || filters.to) {
            filter.createdAt = {
                ...(filters.from ? { $gte: filters.from } : {}),
                ...(filters.to ? { $lte: filters.to } : {}),
            };
        }
        const [orders, total] = await Promise.all([
            Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            Order.countDocuments(filter),
        ]);
        res.json({ data: orders, page, limit, total });
    } catch (error) {
        next(error);
    }
};

export const getAdminOrder: RequestHandler = async (req, res, next) => {
    try {
        const orderId = validateObjectId.parse(req.params.id);
        const [order, payment, tickets] = await Promise.all([
            Order.findById(orderId).lean(),
            Payment.findOne({ orderId }).lean(),
            Ticket.find({ orderId }).lean(),
        ]);
        if (!order) throw new AppError('Order not found', 404);
        res.json({ data: { ...order, payment, tickets } });
    } catch (error) {
        next(error);
    }
};

export const expirePendingOrders = async (): Promise<number> => {
    const expired = await Order.find({
        status: 'PENDING_PAYMENT',
        expiresAt: { $lte: new Date() },
    }).select('_id userId holdId couponId').limit(100);
    for (const order of expired) {
        const session = await mongoose.startSession();
        let updated: Awaited<ReturnType<typeof Order.findById>> = null;
        try {
            updated = await session.withTransaction(async () => {
                const current = await Order.findOne({ _id: order._id, status: 'PENDING_PAYMENT' }).session(session);
                if (!current) return null;
                current.status = 'EXPIRED';
                current.history.push({ status: 'EXPIRED', at: new Date(), note: 'Payment window expired' });
                await current.save({ session });
                if (current.couponId) {
                    const redemption = await CouponRedemption.findOneAndUpdate(
                        { orderId: current._id, couponId: current.couponId, isActive: true },
                        { $set: { isActive: false, status: 'RELEASED' } },
                        { session },
                    );
                    if (redemption) {
                        await Coupon.updateOne({ _id: current.couponId, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } }, { session });
                    }
                }
                await OutboxEvent.updateOne(
                    { type: 'order.created', 'payload.orderId': String(current._id), published: false },
                    { $set: { published: true, processedAt: new Date() } },
                    { session },
                );
                return current;
            });
        } finally {
            await session.endSession();
        }
        if (updated) {
            await releaseSeatHold(order.holdId, String(order.userId));
        }
    }
    return expired.length;
};

export const processRefundRetries = async (): Promise<number> => {
    const events = await OutboxEvent.find({ type: 'refund.retry', published: false }).sort({ createdAt: 1 }).limit(50);
    let processed = 0;
    for (const event of events) {
        const payload = z.object({ refundId: validateObjectId }).parse(event.payload);
        const refund = await Refund.findOneAndUpdate(
            { _id: payload.refundId, status: 'PENDING' },
            { $set: { status: 'SUCCEEDED', lastError: null } },
            { returnDocument: 'after' },
        );
        if (refund) {
            await Order.updateOne(
                { _id: refund.orderId, status: 'REFUND_PENDING' },
                { $set: { status: 'CANCELLED' }, $push: { history: { status: 'CANCELLED', at: new Date(), note: 'Refund completed' } } },
            );
        }
        event.published = true;
        event.processedAt = new Date();
        await event.save();
        processed += 1;
    }
    return processed;
};

export const processPaidOrders = async (): Promise<number> => {
    const events = await OutboxEvent.find({ type: 'order.paid', published: false }).sort({ createdAt: 1 }).limit(50);
    let processed = 0;
    for (const event of events) {
        const payload = z.object({ orderId: validateObjectId }).parse(event.payload);
        const order = await Order.findById(payload.orderId);
        if (!order) {
            event.published = true;
            event.processedAt = new Date();
            await event.save();
            continue;
        }
        const ticketDocs = order.items.map((item) => ({
            orderId: order._id,
            showId: order.showId,
            showSeatId: item.showSeatId,
            userId: order.userId,
            seatLabel: item.seatLabel,
            ticketCode: randomBytes(18).toString('base64url'),
        }));
        await Ticket.bulkWrite(ticketDocs.map((ticket) => ({
            updateOne: {
                filter: { orderId: ticket.orderId, showSeatId: ticket.showSeatId },
                update: { $setOnInsert: ticket },
                upsert: true,
            },
        })));
        await Order.updateOne({ _id: order._id, status: 'PAID' }, {
            $set: { status: 'CONFIRMED' },
            $push: { history: { status: 'CONFIRMED', at: new Date(), note: 'Tickets issued' } },
        });
        const show = await Show.findById(order.showId).select('movieId').lean();
        if (show) {
            await UserMovieSignal.updateOne(
                { userId: order.userId, signalId: `BOOKED:${order._id}` },
                {
                    $setOnInsert: {
                        userId: order.userId,
                        movieId: show.movieId,
                        signalId: `BOOKED:${order._id}`,
                        type: 'BOOKED',
                        weight: 5,
                    },
                },
                { upsert: true },
            );
        }
        event.published = true;
        event.processedAt = new Date();
        await event.save();
        processed += 1;
    }
    return processed;
};
