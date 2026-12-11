import type { RequestHandler } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import Movie from '../models/Movie';
import Screen from '../models/Screen';
import Show from '../models/Show';
import ShowSeat from '../models/ShowSeat';
import Theatre from '../models/Theatre';
import User from '../models/User';
import { requireUserId } from '../middleware/authMiddleware';
import { AppError } from '../utils/appError';
import { userRole } from '../utils/constants';
import { validateObjectId } from '../validators/common';
import { criticalRedis } from '../config/redis';

const rowName = (index: number): string => {
    let value = index + 1;
    let label = '';
    while (value > 0) {
        value -= 1;
        label = String.fromCharCode(65 + value % 26) + label;
        value = Math.floor(value / 26);
    }
    return label;
};

const sectionSchema = z.object({
    tier: z.string().trim().min(1).max(40),
    rows: z.number().int().min(1).max(26),
    seatsPerRow: z.number().int().min(1).max(40),
}).strict();

const theatreCreateSchema = z.object({
    name: z.string().trim().min(1).max(120),
    city: z.string().trim().min(1).max(100),
    address: z.string().trim().min(1).max(500),
    managerId: validateObjectId.optional(),
}).strict();

const showCreateSchema = z.object({
    movieId: validateObjectId,
    screenId: validateObjectId,
    startsAt: z.coerce.date(),
    priceTiers: z.array(z.object({
        tier: z.string().trim().min(1).max(40),
        priceMinor: z.number().int().min(0),
    }).strict()).min(1).max(6),
}).strict();

const pageQuery = z.object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
});

const viewerId = (req: Parameters<RequestHandler>[0]): string => requireUserId(req);
const isAdmin = (req: Parameters<RequestHandler>[0]): boolean => req.userRole === userRole.admin;

const assertTheatreAccess = async (theatreId: string, req: Parameters<RequestHandler>[0]) => {
    const filter = isAdmin(req)
        ? { _id: theatreId }
        : { _id: theatreId, managerId: viewerId(req) };
    const theatre = await Theatre.findOne(filter);
    if (!theatre) throw new AppError('Theatre not found', 404);
    return theatre;
};

const theatreForScreen = async (screenId: string, req: Parameters<RequestHandler>[0]) => {
    const screen = await Screen.findById(screenId);
    if (!screen) throw new AppError('Screen not found', 404);
    await assertTheatreAccess(String(screen.theatreId), req);
    return screen;
};

export const createTheatre: RequestHandler = async (req, res, next) => {
    try {
        const data = theatreCreateSchema.parse(req.body);
        const managerId = isAdmin(req) ? data.managerId : viewerId(req);
        if (!managerId) throw new AppError('An admin must select a manager', 400);
        const manager = await User.findOne({ _id: managerId, role: userRole.manager, status: 'ACTIVE' }).select('_id');
        if (!manager) throw new AppError('Manager not found', 400);
        const theatre = await Theatre.create({ ...data, managerId });
        res.status(201).json({ data: theatre });
    } catch (error) {
        next(error);
    }
};

export const listTheatres: RequestHandler = async (req, res, next) => {
    try {
        const { page, limit } = pageQuery.parse(req.query);
        const filter = isAdmin(req) ? {} : { managerId: viewerId(req) };
        const [theatres, total] = await Promise.all([
            Theatre.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
            Theatre.countDocuments(filter),
        ]);
        res.json({ data: theatres, page, limit, total });
    } catch (error) {
        next(error);
    }
};

export const getTheatre: RequestHandler = async (req, res, next) => {
    try {
        const id = validateObjectId.parse(req.params.id);
        res.json({ data: await assertTheatreAccess(id, req) });
    } catch (error) {
        next(error);
    }
};

export const updateTheatre: RequestHandler = async (req, res, next) => {
    try {
        const id = validateObjectId.parse(req.params.id);
        const data = z.object({
            name: z.string().trim().min(1).max(120).optional(),
            city: z.string().trim().min(1).max(100).optional(),
            address: z.string().trim().min(1).max(500).optional(),
            managerId: validateObjectId.optional(),
        }).strict().refine((value) => Object.keys(value).length > 0).parse(req.body);
        await assertTheatreAccess(id, req);
        if (data.managerId && !isAdmin(req)) throw new AppError('Only admins can change the theatre manager', 403);
        if (data.managerId && !(await User.exists({ _id: data.managerId, role: userRole.manager }))) {
            throw new AppError('Manager not found', 400);
        }
        const theatre = await Theatre.findByIdAndUpdate(id, { $set: data }, { returnDocument: 'after', runValidators: true });
        if (!theatre) throw new AppError('Theatre not found', 404);
        res.json({ data: theatre });
    } catch (error) {
        next(error);
    }
};

export const deleteTheatre: RequestHandler = async (req, res, next) => {
    try {
        const id = validateObjectId.parse(req.params.id);
        await assertTheatreAccess(id, req);
        if (await Show.exists({ theatreId: id })) throw new AppError('Theatre has shows and cannot be deleted', 409);
        await Screen.deleteMany({ theatreId: id });
        await Theatre.deleteOne({ _id: id });
        res.json({ data: { deleted: true } });
    } catch (error) {
        next(error);
    }
};

export const createScreen: RequestHandler = async (req, res, next) => {
    try {
        const theatreId = validateObjectId.parse(req.params.id);
        await assertTheatreAccess(theatreId, req);
        const data = z.object({
            name: z.string().trim().min(1).max(100),
            layout: z.array(sectionSchema).min(1).max(20),
        }).strict().parse(req.body);
        const totalSeats = data.layout.reduce((sum, section) => sum + section.rows * section.seatsPerRow, 0);
        const screen = await Screen.create({ ...data, theatreId, totalSeats });
        res.status(201).json({ data: screen });
    } catch (error) {
        next(error);
    }
};

export const listScreens: RequestHandler = async (req, res, next) => {
    try {
        const theatreId = validateObjectId.parse(req.params.id);
        await assertTheatreAccess(theatreId, req);
        res.json({ data: await Screen.find({ theatreId }).sort({ name: 1 }).lean() });
    } catch (error) {
        next(error);
    }
};

export const updateScreen: RequestHandler = async (req, res, next) => {
    try {
        const screenId = validateObjectId.parse(req.params.id);
        const screen = await theatreForScreen(screenId, req);
        const data = z.object({
            name: z.string().trim().min(1).max(100).optional(),
            layout: z.array(sectionSchema).min(1).max(20).optional(),
        }).strict().refine((value) => Object.keys(value).length > 0).parse(req.body);
        if (data.layout && await Show.exists({ screenId })) throw new AppError('Screen layout cannot change after shows are scheduled', 409);
        const totalSeats = data.layout
            ? data.layout.reduce((sum, section) => sum + section.rows * section.seatsPerRow, 0)
            : screen.totalSeats;
        const updated = await Screen.findByIdAndUpdate(screenId, { $set: { ...data, totalSeats } }, { returnDocument: 'after', runValidators: true });
        res.json({ data: updated });
    } catch (error) {
        next(error);
    }
};

export const deleteScreen: RequestHandler = async (req, res, next) => {
    try {
        const screenId = validateObjectId.parse(req.params.id);
        await theatreForScreen(screenId, req);
        if (await Show.exists({ screenId })) throw new AppError('Screen has shows and cannot be deleted', 409);
        await Screen.deleteOne({ _id: screenId });
        res.json({ data: { deleted: true } });
    } catch (error) {
        next(error);
    }
};

export const createShow: RequestHandler = async (req, res, next) => {
    const session = await mongoose.startSession();
    try {
        const data = showCreateSchema.parse(req.body);
        if (data.startsAt <= new Date()) throw new AppError('Show must start in the future', 400);
        const created = await session.withTransaction(async () => {
            const screen = await Screen.findByIdAndUpdate(
                data.screenId,
                { $inc: { showWriteVersion: 1 } },
                { returnDocument: 'after', session },
            );
            if (!screen) throw new AppError('Screen not found', 404);
            const theatre = await assertTheatreAccess(String(screen.theatreId), req);
            const movie = await Movie.findById(data.movieId).session(session);
            if (!movie) throw new AppError('Movie not found', 404);
            const expectedTiers = new Set(screen.layout.map((section) => section.tier));
            const prices = new Map(data.priceTiers.map((price) => [price.tier, price.priceMinor]));
            if (prices.size !== data.priceTiers.length || prices.size !== expectedTiers.size || [...expectedTiers].some((tier) => !prices.has(tier))) {
                throw new AppError('A price must be supplied for every screen tier', 400);
            }
            const endsAt = new Date(data.startsAt.getTime() + (movie.runtimeMin + 15) * 60_000);
            if (await Show.exists({
                screenId: screen._id,
                status: { $ne: 'CANCELLED' },
                startsAt: { $lt: endsAt },
                endsAt: { $gt: data.startsAt },
            }).session(session)) throw new AppError('SHOW_OVERLAP', 409);
            const [show] = await Show.create([{
                movieId: movie._id,
                screenId: screen._id,
                theatreId: theatre._id,
                startsAt: data.startsAt,
                endsAt,
                status: 'ON_SALE',
                priceTiers: data.priceTiers,
                seatCounts: { total: screen.totalSeats, sold: 0 },
            }], { session });
            if (!show) throw new AppError('Show creation failed', 500);
            let rowOffset = 0;
            const seats: Array<Record<string, unknown>> = [];
            for (const section of screen.layout) {
                const priceMinor = prices.get(section.tier);
                if (priceMinor === undefined) throw new AppError('A screen tier has no price', 400);
                for (let row = 0; row < section.rows; row += 1) {
                    const rowLabel = rowName(rowOffset + row);
                    for (let seatNumber = 1; seatNumber <= section.seatsPerRow; seatNumber += 1) {
                        seats.push({
                            showId: show._id,
                            seatLabel: `${rowLabel}-${seatNumber}`,
                            rowLabel,
                            seatNumber,
                            tier: section.tier,
                            priceMinor,
                            expireAt: new Date(endsAt.getTime() + 90 * 24 * 60 * 60_000),
                        });
                    }
                }
                rowOffset += section.rows;
            }
            await ShowSeat.insertMany(seats, { session, ordered: true });
            return show;
        });
        res.status(201).json({ data: created });
    } catch (error) {
        next(error);
    } finally {
        await session.endSession();
    }
};

export const listShows: RequestHandler = async (req, res, next) => {
    try {
        const { page, limit } = pageQuery.parse(req.query);
        const filters = z.object({
            theatreId: validateObjectId.optional(),
            movieId: validateObjectId.optional(),
            status: z.enum(['SCHEDULED', 'ON_SALE', 'CANCELLED', 'COMPLETED']).optional(),
        }).parse(req.query);
        const filter: Record<string, unknown> = { ...filters };
        if (!isAdmin(req)) {
            const theatres = await Theatre.find({ managerId: viewerId(req) }).select('_id').lean();
            filter.theatreId = { $in: theatres.map((theatre) => theatre._id) };
        }
        const [shows, total] = await Promise.all([
            Show.find(filter).sort({ startsAt: 1 }).skip((page - 1) * limit).limit(limit).lean(),
            Show.countDocuments(filter),
        ]);
        res.json({ data: shows, page, limit, total });
    } catch (error) {
        next(error);
    }
};

export const updateShow: RequestHandler = async (req, res, next) => {
    try {
        const showId = validateObjectId.parse(req.params.id);
        const show = await Show.findById(showId);
        if (!show) throw new AppError('Show not found', 404);
        await assertTheatreAccess(String(show.theatreId), req);
        if ((show.seatCounts?.sold ?? 0) > 0) throw new AppError('Show prices cannot change after a seat is sold', 409);
        const data = z.object({
            highDemand: z.boolean().optional(),
            priceTiers: z.array(z.object({
                tier: z.string().trim().min(1).max(40),
                priceMinor: z.number().int().min(0),
            }).strict()).min(1).max(6).optional(),
        }).strict().refine((value) => Object.keys(value).length > 0).parse(req.body);
        if (data.priceTiers) {
            const screen = await Screen.findById(show.screenId);
            const byTier = new Map(data.priceTiers.map((entry) => [entry.tier, entry.priceMinor]));
            if (!screen || screen.layout.some((section) => !byTier.has(section.tier))) {
                throw new AppError('A price must be supplied for every screen tier', 400);
            }
            await ShowSeat.bulkWrite(
                [...byTier].map(([tier, priceMinor]) => ({
                    updateMany: {
                        filter: { showId, tier, status: 'AVAILABLE' },
                        update: { $set: { priceMinor } },
                    },
                })),
            );
        }
        const updated = await Show.findByIdAndUpdate(showId, { $set: data }, { returnDocument: 'after', runValidators: true });
        res.json({ data: updated });
    } catch (error) {
        next(error);
    }
};

export const cancelShow: RequestHandler = async (req, res, next) => {
    try {
        const showId = validateObjectId.parse(req.params.id);
        const show = await Show.findById(showId);
        if (!show) throw new AppError('Show not found', 404);
        await assertTheatreAccess(String(show.theatreId), req);
        if ((show.seatCounts?.sold ?? 0) > 0) throw new AppError('A show with sold seats requires refunds before cancellation', 409);
        if (show.status === 'CANCELLED') throw new AppError('Show is already cancelled', 409);
        const updated = await Show.findByIdAndUpdate(showId, { $set: { status: 'CANCELLED' } }, { returnDocument: 'after' });
        res.json({ data: updated });
    } catch (error) {
        next(error);
    }
};

export const getShow: RequestHandler = async (req, res, next) => {
    try {
        const showId = validateObjectId.parse(req.params.id);
        const show = await Show.findById(showId).lean();
        if (!show) throw new AppError('Show not found', 404);
        const [movie, theatre, screen] = await Promise.all([
            Movie.findById(show.movieId).select('title runtimeMin posterUrl').lean(),
            Theatre.findById(show.theatreId).select('name city address').lean(),
            Screen.findById(show.screenId).select('name').lean(),
        ]);
        res.json({ data: { ...show, movie, theatre, screen } });
    } catch (error) {
        next(error);
    }
};

export const getShowSeats: RequestHandler = async (req, res, next) => {
    try {
        const showId = validateObjectId.parse(req.params.id);
        if (!(await Show.exists({ _id: showId }))) throw new AppError('Show not found', 404);
        const seats = await ShowSeat.find({ showId }).select('seatLabel rowLabel seatNumber tier priceMinor status').sort({ rowLabel: 1, seatNumber: 1 }).lean();
        const holdKeys = seats.map((seat) => `seat-hold:${showId}:${String(seat._id)}`);
        const held = holdKeys.length ? await criticalRedis.mget(...holdKeys) : [];
        res.json({
            data: seats.map((seat, index) => ({
                ...seat,
                status: seat.status === 'AVAILABLE' && held[index] ? 'HELD' : seat.status,
            })),
        });
    } catch (error) {
        next(error);
    }
};

export const listShowsForMovie: RequestHandler = async (req, res, next) => {
    try {
        const movieId = validateObjectId.parse(req.params.id);
        const city = z.string().trim().min(1).max(100).optional().parse(req.query.city);
        const date = z.coerce.date().optional().parse(req.query.date);
        const start = date ? new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())) : new Date();
        const end = new Date(start.getTime() + 24 * 60 * 60_000);
        const theatres = city ? await Theatre.find({ city: new RegExp(`^${city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }).select('_id name city address').lean() : await Theatre.find().select('_id name city address').lean();
        const shows = await Show.find({
            movieId,
            theatreId: { $in: theatres.map((theatre) => theatre._id) },
            status: { $in: ['SCHEDULED', 'ON_SALE'] },
            startsAt: { $gte: start, $lt: end },
        }).sort({ startsAt: 1 }).lean();
        res.json({
            data: theatres.map((theatre) => ({
                theatre,
                shows: shows.filter((show) => String(show.theatreId) === String(theatre._id)),
            })).filter((group) => group.shows.length > 0),
        });
    } catch (error) {
        next(error);
    }
};
