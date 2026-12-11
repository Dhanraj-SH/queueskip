import type { RequestHandler } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import Coupon from '../models/Coupon';
import CouponRedemption from '../models/CouponRedemption';
import Offer from '../models/Offer';
import Order from '../models/Order';
import Screen from '../models/Screen';
import Show from '../models/Show';
import ShowSeat from '../models/ShowSeat';
import { requireUserId } from '../middleware/authMiddleware';
import { AppError } from '../utils/appError';
import { validateObjectId } from '../validators/common';

const pageSchema = z.object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
});

const couponSchema = z.object({
    code: z.string().trim().min(1).max(30).transform((value) => value.toUpperCase()),
    type: z.enum(['PERCENT', 'FLAT']),
    value: z.number().int().min(1),
    validFrom: z.coerce.date(),
    validTo: z.coerce.date(),
    maxTotalUses: z.number().int().positive().nullable().optional(),
    maxDiscountMinor: z.number().int().nonnegative().nullable().optional(),
    minOrderMinor: z.number().int().nonnegative().default(0),
    firstBookingOnly: z.boolean().default(false),
    rules: z.object({
        movieIds: z.array(validateObjectId).default([]),
        theatreIds: z.array(validateObjectId).default([]),
        daysOfWeek: z.array(z.number().int().min(0).max(6)).default([]),
        tiers: z.array(z.string().trim().min(1).max(40)).default([]),
    }).default({ movieIds: [], theatreIds: [], daysOfWeek: [], tiers: [] }),
}).strict().superRefine((value, context) => {
    if (value.validTo <= value.validFrom) {
        context.addIssue({ code: 'custom', path: ['validTo'], message: 'validTo must be after validFrom' });
    }
    if (value.type === 'PERCENT' && value.value > 100) {
        context.addIssue({ code: 'custom', path: ['value'], message: 'Percentage cannot exceed 100' });
    }
});

const offerSchema = z.object({
    title: z.string().trim().min(1).max(160),
    description: z.string().trim().max(1000).default(''),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    enabled: z.boolean().default(true),
    couponId: validateObjectId.nullable().optional(),
}).strict().refine((value) => value.endsAt > value.startsAt, 'endsAt must be after startsAt');

const invalidCoupon = (): AppError => new AppError('COUPON_INVALID', 422);

export const listActiveOffers: RequestHandler = async (_req, res) => {
    const now = new Date();
    const offers = await Offer.find({ enabled: true, startsAt: { $lte: now }, endsAt: { $gt: now } })
        .sort({ startsAt: 1 })
        .populate({ path: 'couponId', select: 'code' })
        .lean();
    res.json({ data: offers });
};

export const createCoupon: RequestHandler = async (req, res, next) => {
    try {
        const data = couponSchema.parse(req.body);
        const coupon = await Coupon.create(data);
        res.status(201).json({ data: coupon });
    } catch (error) {
        next(error);
    }
};

export const listCoupons: RequestHandler = async (req, res, next) => {
    try {
        const { page, limit } = pageSchema.parse(req.query);
        const enabled = z.preprocess(
            (value) => value === 'true' ? true : value === 'false' ? false : value,
            z.boolean().optional(),
        ).parse(req.query.enabled);
        const filter = enabled === undefined ? {} : { enabled };
        const [data, total] = await Promise.all([
            Coupon.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            Coupon.countDocuments(filter),
        ]);
        res.json({ data, page, limit, total });
    } catch (error) {
        next(error);
    }
};

export const getCoupon: RequestHandler = async (req, res, next) => {
    try {
        const couponId = validateObjectId.parse(req.params.id);
        const coupon = await Coupon.findById(couponId).lean();
        if (!coupon) throw new AppError('Coupon not found', 404);
        res.json({ data: coupon });
    } catch (error) {
        next(error);
    }
};

export const updateCoupon: RequestHandler = async (req, res, next) => {
    try {
        const couponId = validateObjectId.parse(req.params.id);
        const data = z.object({
            enabled: z.boolean().optional(),
            validFrom: z.coerce.date().optional(),
            validTo: z.coerce.date().optional(),
            maxTotalUses: z.number().int().positive().nullable().optional(),
            maxDiscountMinor: z.number().int().nonnegative().nullable().optional(),
            minOrderMinor: z.number().int().nonnegative().optional(),
            firstBookingOnly: z.boolean().optional(),
            rules: couponSchema.shape.rules.optional(),
        }).strict().refine((value) => Object.keys(value).length > 0).parse(req.body);
        const current = await Coupon.findById(couponId);
        if (!current) throw new AppError('Coupon not found', 404);
        const validFrom = data.validFrom ?? current.validFrom;
        const validTo = data.validTo ?? current.validTo;
        if (validTo <= validFrom) throw new AppError('validTo must be after validFrom', 400);
        if (data.maxTotalUses !== undefined && data.maxTotalUses !== null && data.maxTotalUses < current.usedCount) {
            throw new AppError('maxTotalUses cannot be lower than current usage', 400);
        }
        Object.assign(current, data);
        await current.save();
        res.json({ data: current });
    } catch (error) {
        next(error);
    }
};

export const deleteCoupon: RequestHandler = async (req, res, next) => {
    try {
        const couponId = validateObjectId.parse(req.params.id);
        if (await CouponRedemption.exists({ couponId })) {
            await Coupon.updateOne({ _id: couponId }, { $set: { enabled: false } });
            throw new AppError('Coupon was redeemed and has been disabled instead', 409);
        }
        const result = await Coupon.deleteOne({ _id: couponId });
        if (result.deletedCount === 0) throw new AppError('Coupon not found', 404);
        res.json({ data: { deleted: true } });
    } catch (error) {
        next(error);
    }
};

export const createOffer: RequestHandler = async (req, res, next) => {
    try {
        const data = offerSchema.parse(req.body);
        if (data.couponId && !(await Coupon.exists({ _id: data.couponId }))) throw new AppError('Coupon not found', 400);
        const offer = await Offer.create(data);
        res.status(201).json({ data: offer });
    } catch (error) {
        next(error);
    }
};

export const listOffersAdmin: RequestHandler = async (_req, res) => {
    res.json({ data: await Offer.find().sort({ startsAt: -1 }).lean() });
};

export const updateOffer: RequestHandler = async (req, res, next) => {
    try {
        const offerId = validateObjectId.parse(req.params.id);
        const data = z.object({
            title: z.string().trim().min(1).max(160).optional(),
            description: z.string().trim().max(1000).optional(),
            startsAt: z.coerce.date().optional(),
            endsAt: z.coerce.date().optional(),
            enabled: z.boolean().optional(),
            couponId: validateObjectId.nullable().optional(),
        }).strict().refine((value) => Object.keys(value).length > 0).parse(req.body);
        const current = await Offer.findById(offerId);
        if (!current) throw new AppError('Offer not found', 404);
        if (data.couponId && !(await Coupon.exists({ _id: data.couponId }))) throw new AppError('Coupon not found', 400);
        const startsAt = data.startsAt ?? current.startsAt;
        const endsAt = data.endsAt ?? current.endsAt;
        if (endsAt <= startsAt) throw new AppError('endsAt must be after startsAt', 400);
        Object.assign(current, data);
        await current.save();
        res.json({ data: current });
    } catch (error) {
        next(error);
    }
};

export const deleteOffer: RequestHandler = async (req, res, next) => {
    try {
        const offerId = validateObjectId.parse(req.params.id);
        const result = await Offer.deleteOne({ _id: offerId });
        if (result.deletedCount === 0) throw new AppError('Offer not found', 404);
        res.json({ data: { deleted: true } });
    } catch (error) {
        next(error);
    }
};

export const applyCoupon: RequestHandler = async (req, res, next) => {
    const session = await mongoose.startSession();
    try {
        const orderId = validateObjectId.parse(req.params.id);
        const { code } = z.object({ code: z.string().trim().min(1).max(30) }).strict().parse(req.body);
        const userId = requireUserId(req);
        const result = await session.withTransaction(async () => {
            const order = await Order.findOne({ _id: orderId, userId, status: 'PENDING_PAYMENT' }).session(session);
            if (!order) throw new AppError('Order not found or cannot be changed', 404);
            const now = new Date();
            const coupon = await Coupon.findOne({
                code: code.toUpperCase(),
                enabled: true,
                validFrom: { $lte: now },
                validTo: { $gt: now },
                minOrderMinor: { $lte: order.subtotalMinor },
                $or: [{ maxTotalUses: null }, { maxTotalUses: { $exists: false } }, { $expr: { $lt: ['$usedCount', '$maxTotalUses'] } }],
            }).session(session);
            if (!coupon) throw invalidCoupon();
            if (coupon.firstBookingOnly && await Order.exists({ userId, status: 'CONFIRMED' }).session(session)) throw invalidCoupon();
            const show = await Show.findById(order.showId).session(session);
            const seatIds = order.items.map((item) => item.showSeatId);
            const seats = await ShowSeat.find({ _id: { $in: seatIds } }).session(session).lean();
            if (!show) throw invalidCoupon();
            const rules = coupon.rules;
            if (
                (rules?.movieIds?.length && !rules.movieIds.some((id) => String(id) === String(show.movieId))) ||
                (rules?.theatreIds?.length && !rules.theatreIds.some((id) => String(id) === String(show.theatreId))) ||
                (rules?.daysOfWeek?.length && !rules.daysOfWeek.includes(show.startsAt.getDay())) ||
                (rules?.tiers?.length && !seats.every((seat) => rules.tiers?.includes(seat.tier)))
            ) throw invalidCoupon();
            const screen = await Screen.findById(show.screenId).session(session);
            if (!screen) throw invalidCoupon();
            const redemption = await CouponRedemption.findOne({ orderId, isActive: true }).session(session);
            if (redemption) {
                await CouponRedemption.updateOne({ _id: redemption._id }, { $set: { isActive: false, status: 'RELEASED' } }, { session });
                await Coupon.updateOne({ _id: redemption.couponId, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } }, { session });
            }
            const updateFilter: Record<string, unknown> = {
                _id: coupon._id,
                enabled: true,
                validFrom: { $lte: now },
                validTo: { $gt: now },
            };
            if (coupon.maxTotalUses !== null && coupon.maxTotalUses !== undefined) {
                updateFilter.$expr = { $lt: ['$usedCount', '$maxTotalUses'] };
            }
            const claimed = await Coupon.findOneAndUpdate(
                updateFilter,
                { $inc: { usedCount: 1 } },
                { returnDocument: 'after', session },
            );
            if (!claimed) throw invalidCoupon();
            try {
                await CouponRedemption.create([{
                    couponId: coupon._id,
                    userId,
                    orderId,
                    status: 'RESERVED',
                    isActive: true,
                }], { session });
            } catch (error) {
                if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) throw invalidCoupon();
                throw error;
            }
            const rawDiscount = coupon.type === 'PERCENT'
                ? Math.floor(order.subtotalMinor * coupon.value / 100)
                : coupon.value;
            const discountMinor = Math.min(
                order.subtotalMinor + order.feeMinor,
                coupon.maxDiscountMinor == null ? rawDiscount : Math.min(rawDiscount, coupon.maxDiscountMinor),
            );
            order.couponId = coupon._id;
            order.couponCode = coupon.code;
            order.discountMinor = discountMinor;
            order.totalMinor = Math.max(0, order.subtotalMinor + order.feeMinor - discountMinor);
            await order.save({ session });
            return order;
        });
        if (!result) throw new AppError('Coupon application failed', 500);
        res.json({ data: result });
    } catch (error) {
        next(error);
    } finally {
        await session.endSession();
    }
};

export const removeCoupon: RequestHandler = async (req, res, next) => {
    const session = await mongoose.startSession();
    try {
        const orderId = validateObjectId.parse(req.params.id);
        const userId = requireUserId(req);
        const order = await session.withTransaction(async () => {
            const current = await Order.findOne({ _id: orderId, userId, status: 'PENDING_PAYMENT' }).session(session);
            if (!current) throw new AppError('Order not found or cannot be changed', 404);
            const redemption = await CouponRedemption.findOne({ orderId, isActive: true }).session(session);
            if (!redemption) throw new AppError('Order has no active coupon', 404);
            await CouponRedemption.updateOne({ _id: redemption._id }, { $set: { isActive: false, status: 'RELEASED' } }, { session });
            await Coupon.updateOne({ _id: redemption.couponId, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } }, { session });
            current.couponId = null;
            current.couponCode = null;
            current.discountMinor = 0;
            current.totalMinor = current.subtotalMinor + current.feeMinor;
            await current.save({ session });
            return current;
        });
        res.json({ data: order });
    } catch (error) {
        next(error);
    } finally {
        await session.endSession();
    }
};
