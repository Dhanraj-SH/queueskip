import type { RequestHandler } from 'express';
import Movie from '../models/Movie';
import Order from '../models/Order';
import UserMovieSignal from '../models/UserMovieSignal';
import { requireUserId } from '../middleware/authMiddleware';
import { validateObjectId } from '../validators/common';

export const getSimilarMovies: RequestHandler = async (req, res, next) => {
    try {
        const movieId = validateObjectId.parse(req.params.id);
        const movie = await Movie.findById(movieId).select('genres');
        if (!movie) {
            res.status(404).json({ message: 'Movie not found' });
            return;
        }
        const similar = await Movie.aggregate([
            { $match: { _id: { $ne: movie._id }, genres: { $in: movie.genres } } },
            { $set: { sharedGenres: { $size: { $setIntersection: ['$genres', movie.genres] } } } },
            { $sort: { sharedGenres: -1, ratingAvg: -1, ratingCount: -1 } },
            { $limit: 10 },
        ]);
        res.json({ data: similar });
    } catch (error) {
        next(error);
    }
};

export const getMyRecommendations: RequestHandler = async (req, res, next) => {
    try {
        const userId = requireUserId(req);
        const since = new Date(Date.now() - 180 * 24 * 60 * 60_000);
        const signals = await UserMovieSignal.find({ userId, createdAt: { $gte: since } }).lean();
        const bookedOrders = await Order.find({ userId, status: { $in: ['PAID', 'CONFIRMED'] } }).select('showId').lean();
        const excludedMovieIds: string[] = [];
        if (bookedOrders.length) {
            const shows = await import('../models/Show').then(({ default: Show }) =>
                Show.find({ _id: { $in: bookedOrders.map((order) => order.showId) } }).select('movieId').lean(),
            );
            excludedMovieIds.push(...shows.map((show) => String(show.movieId)));
        }
        let movies;
        if (!signals.length) {
            movies = await Movie.find({ _id: { $nin: excludedMovieIds } }).sort({ ratingAvg: -1, ratingCount: -1 }).limit(10).lean();
        } else {
            const watchedMovieIds = [...new Set(signals.map((signal) => String(signal.movieId)))];
            const sourceMovies = await Movie.find({ _id: { $in: watchedMovieIds } }).select('genres').lean();
            const weightByMovie = new Map<string, number>();
            for (const signal of signals) {
                weightByMovie.set(String(signal.movieId), (weightByMovie.get(String(signal.movieId)) ?? 0) + signal.weight);
            }
            const genreScores = new Map<string, number>();
            for (const source of sourceMovies) {
                const weight = weightByMovie.get(String(source._id)) ?? 0;
                for (const genre of source.genres) genreScores.set(genre, (genreScores.get(genre) ?? 0) + weight);
            }
            const preferredGenres = [...genreScores.entries()]
                .sort((left, right) => right[1] - left[1])
                .slice(0, 3)
                .map(([genre]) => genre);
            movies = preferredGenres.length
                ? await Movie.find({
                    genres: { $in: preferredGenres },
                    _id: { $nin: [...excludedMovieIds, ...watchedMovieIds] },
                }).sort({ ratingAvg: -1, ratingCount: -1 }).limit(10).lean()
                : await Movie.find({ _id: { $nin: excludedMovieIds } }).sort({ ratingAvg: -1, ratingCount: -1 }).limit(10).lean();
        }
        res.json({ data: movies });
    } catch (error) {
        next(error);
    }
};

export const createWatchlistSignal = async (userId: string, movieId: string): Promise<void> => {
    await UserMovieSignal.updateOne(
        { userId, signalId: `WATCHLIST:${movieId}` },
        { $setOnInsert: { userId, movieId, signalId: `WATCHLIST:${movieId}`, type: 'WATCHLIST', weight: 3 } },
        { upsert: true },
    );
};
