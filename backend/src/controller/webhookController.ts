import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import Coupon from '../models/Coupon';
import CouponRedemption from '../models/CouponRedemption';
import Order from '../models/Order';
import OutboxEvent from '../models/OutboxEvent';
import Payment from '../models/Payment';
import PaymentEvent from '../models/PaymentEvent';
import Refund from '../models/Refund';
import Show from '../models/Show';
import ShowSeat from '../models/ShowSeat';
import { releaseSeatHold } from '../service/holdService';
import { AppError } from '../utils/appError';

const eventSchema = z.object({
    eventId: z.string().min(1).max(200),
    providerOrderId: z.string().min(1).max(200),
    providerPaymentId: z.string().min(1).max(200),
    status: z.enum(['succeeded', 'failed']),
});

export const handlePaymentWebhook: RequestHandler = async (req, res, next) => {
    const secret = process.env.PAYMENT_WEBHOOK_SECRET;
    if (!secret) {
        next(new AppError('Payment webhook is not configured', 503));
        return;
    }
    try {
        if (!Buffer.isBuffer(req.body)) throw new AppError('Webhook body must be raw JSON', 400);
        const signature = req.get('x-payment-signature') || '';
        const expected = createHmac('sha256', secret).update(req.body).digest('hex');
        const actualBuffer = Buffer.from(signature, 'hex');
        const expectedBuffer = Buffer.from(expected, 'hex');
        if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
            throw new AppError('Invalid webhook signature', 401);
        }
        const event = eventSchema.parse(JSON.parse(req.body.toString('utf8')));
        const payloadHash = createHash('sha256').update(req.body).digest('hex');
        const payment = await Payment.findOne({ providerOrderId: event.providerOrderId });
        if (!payment || String(payment.providerPaymentId) !== event.providerPaymentId) {
            throw new AppError('Payment reference not found', 404);
        }
        const session = await mongoose.startSession();
        const release: { current: { holdId: string; userId: string } | null } = { current: null };
        try {
            await session.withTransaction(async () => {
                await PaymentEvent.create([{
                    ...event,
                    payloadHash,
                    processedAt: new Date(),
                }], { session });
                const currentPayment = await Payment.findById(payment._id).session(session);
                const order = await Order.findById(payment.orderId).session(session);
                if (!currentPayment || !order) throw new AppError('Payment order not found', 404);
                if (order.status === 'PAID' || order.status === 'CONFIRMED') return;
                if (event.status === 'failed') {
                    currentPayment.status = 'FAILED';
                    await currentPayment.save({ session });
                    order.status = 'CANCELLED';
                    order.history.push({ status: 'CANCELLED', at: new Date(), note: 'Payment provider reported failure' });
                    await order.save({ session });
                    if (order.couponId) {
                        const redemption = await CouponRedemption.findOneAndUpdate(
                            { orderId: order._id, couponId: order.couponId, isActive: true },
                            { $set: { isActive: false, status: 'RELEASED' } },
                            { session },
                        );
                        if (redemption) {
                            await Coupon.updateOne({ _id: order.couponId, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } }, { session });
                        }
                    }
                    release.current = { holdId: order.holdId, userId: String(order.userId) };
                    return;
                }
                const seatIds = order.items.map((item) => item.showSeatId);
                const sold = await ShowSeat.updateMany(
                    { _id: { $in: seatIds }, showId: order.showId, status: 'AVAILABLE' },
                    { $set: { status: 'SOLD' } },
                    { session },
                );
                currentPayment.providerPaymentId = event.providerPaymentId;
                currentPayment.status = 'SUCCEEDED';
                await currentPayment.save({ session });
                if (sold.modifiedCount !== seatIds.length) {
                    await ShowSeat.updateMany({ _id: { $in: seatIds }, showId: order.showId, status: 'SOLD' }, { $set: { status: 'AVAILABLE' } }, { session });
                    order.status = 'REFUND_PENDING';
                    order.history.push({ status: 'REFUND_PENDING', at: new Date(), note: 'Seats became unavailable after provider payment' });
                    await order.save({ session });
                    const refund = await Refund.findOneAndUpdate(
                        { orderId: order._id },
                        { $setOnInsert: { orderId: order._id, paymentId: currentPayment._id, amountMinor: currentPayment.amountMinor, status: 'PENDING' } },
                        { upsert: true, session, returnDocument: 'after' },
                    );
                    if (refund) {
                        await OutboxEvent.create([{ type: 'refund.retry', payload: { refundId: String(refund._id) } }], { session });
                    }
                    release.current = { holdId: order.holdId, userId: String(order.userId) };
                    return;
                }
                await Show.updateOne({ _id: order.showId }, { $inc: { 'seatCounts.sold': seatIds.length } }, { session });
                order.status = 'PAID';
                order.history.push({ status: 'PAID', at: new Date(), note: 'Payment provider confirmed payment' });
                await order.save({ session });
                await OutboxEvent.create([{ type: 'order.paid', payload: { orderId: String(order._id) } }], { session });
                if (order.couponId) {
                    await CouponRedemption.updateOne(
                        { orderId: order._id, couponId: order.couponId, isActive: true },
                        { $set: { status: 'COMMITTED', isActive: false } },
                        { session },
                    );
                }
                release.current = { holdId: order.holdId, userId: String(order.userId) };
            });
        } finally {
            await session.endSession();
        }
        if (release.current) await releaseSeatHold(release.current.holdId, release.current.userId);
        res.json({ data: { accepted: true } });
    } catch (error) {
        if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) {
            next(new AppError('Webhook event was already processed', 409));
            return;
        }
        next(error);
    }
};
