import type { RequestHandler } from 'express';
import { z } from 'zod';
import Movie from '../models/Movie';
import Watchlist from '../models/Watchlist';
import { validateObjectId } from '../validators/common';
import { requireUserId } from '../middleware/authMiddleware';
import { AppError } from '../utils/appError';
import { createWatchlistSignal } from './recommendationController';

export const getWatchlist: RequestHandler = async (req, res, next) => {
    try {
        const rows = await Watchlist.find({ userId: requireUserId(req) })
            .sort({ createdAt: -1 })
            .lean();
        const movies = await Movie.find({ _id: { $in: rows.map((row) => row.movieId) } }).lean();
        const movieById = new Map(movies.map((movie) => [String(movie._id), movie]));
        const data = rows.flatMap((row) => {
            const movie = movieById.get(String(row.movieId));
            return movie ? [{ ...movie, addedAt: row.createdAt }] : [];
        });
        res.json({ data, message: 'Watchlist' });
    } catch (error) {
        next(error);
    }
};

export const addToWatchlist: RequestHandler = async (req, res, next) => {
    try {
        const { movieId } = z.object({ movieId: validateObjectId }).parse(req.body);
        if (!(await Movie.exists({ _id: movieId }))) throw new AppError('Movie not found', 404);
        const result = await Watchlist.updateOne(
            { userId: requireUserId(req), movieId },
            { $setOnInsert: { userId: requireUserId(req), movieId } },
            { upsert: true },
        );
        if (result.upsertedCount > 0) {
            void createWatchlistSignal(requireUserId(req), movieId)
                .catch((error: unknown) => console.error('Could not record watchlist recommendation signal:', error));
        }
        res.status(201).json({ data: { inWatchlist: true }, message: 'Added to watchlist' });
    } catch (error) {
        next(error);
    }
};

export const checkWatchlistStatus: RequestHandler = async (req, res, next) => {
    try {
        const movieId = validateObjectId.parse(req.params.movieId);
        const exists = await Watchlist.exists({ userId: requireUserId(req), movieId });
        res.json({ data: { inWatchlist: Boolean(exists) } });
    } catch (error) {
        next(error);
    }
};

export const removeFromWatchlist: RequestHandler = async (req, res, next) => {
    try {
        const movieId = validateObjectId.parse(req.params.movieId);
        const result = await Watchlist.deleteOne({ userId: requireUserId(req), movieId });
        if (result.deletedCount === 0) throw new AppError('Movie is not in your watchlist', 404);
        res.json({ data: { inWatchlist: false }, message: 'Removed from watchlist' });
    } catch (error) {
        next(error);
    }
};
