import Movie, { MovieRecord } from '../models/Movie';
import type { ClientSession } from 'mongoose';
import Review from '../models/Review';
import ReviewReport from '../models/ReviewReport';
import ReviewVote from '../models/ReviewVote';
import Show from '../models/Show';
import Watchlist from '../models/Watchlist';
import type { CreateMovieData, ListMovieQuery, SearchMovieQuery, UpdateMovieData } from '../validators/movie';

export const getMovieById = async(movieId: string): Promise<MovieRecord | null> => {
    return await Movie.findById(movieId);
};

export const createMovie = async (movieData: CreateMovieData): Promise<MovieRecord> => {
    return await Movie.create(movieData);
};

export const updateMovieById = async (movieId: string, movieData: UpdateMovieData): Promise<MovieRecord | null> => {
    return await Movie.findByIdAndUpdate(
        movieId,
        { $set: movieData },
        { returnDocument: 'after', runValidators: true },
    );
};

export type DeleteMovieResult =
    | { status: 'not-found' }
    | { status: 'has-shows' }
    | { status: 'deleted'; movie: MovieRecord };

export const deleteMovieById = async ( movieId: string, session: ClientSession ): Promise<DeleteMovieResult> => {
    const movie = await Movie.findById(movieId).session(session);

    if (!movie) {
        return { status: 'not-found' };
    }

    const showExists = await Show.exists({ movieId }).session(session);

    if (showExists) {
        return { status: 'has-shows' };
    }

    const reviews = await Review.find({ movieId }).select('_id').session(session).lean();
    const reviewIds = reviews.map((review) => review._id);

    if (reviewIds.length > 0) {
        await ReviewVote.deleteMany({ reviewId: { $in: reviewIds } }, { session });
        await ReviewReport.deleteMany({ reviewId: { $in: reviewIds } }, { session });
    }

    await Review.deleteMany({ movieId }, { session });
    await Watchlist.deleteMany({ movieId }, { session });

    const deletedMovie = await Movie.findByIdAndDelete(movieId, { session });

    if (!deletedMovie) {
        return { status: 'not-found' };
    }

    return { status: 'deleted', movie: deletedMovie };
};

export const listMovie = async (query: ListMovieQuery) => {
    const { q, genre, language, certification, status, sortBy, order, page, limit } = query;
    const filter: Record<string, unknown> = {};

    if (q) {
        filter.$text = { $search: q };
    }

    if (genre) {
        filter.genres = genre;
    }

    if (language) {
        filter.language = language;
    }

    if (certification) {
        filter.certification = certification;
    }

    if (status) {
        filter.status = status;
    }

    const sort: Record<string, 1 | -1> = {
        [sortBy]: order === 'asc' ? 1 : -1,
    };

    const skip = (page - 1) * limit;
    const moviesQuery = q
        ? Movie.find(filter, { score: { $meta: 'textScore' } }).sort({
              score: { $meta: 'textScore' },
              ...sort,
          })
        : Movie.find(filter).sort(sort);

    const [movies, total] = await Promise.all([
        moviesQuery.skip(skip).limit(limit).lean(),
        Movie.countDocuments(filter),
    ]);

    return {
        movie: movies,
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};

export const searchMovies = async (query: SearchMovieQuery) => {
    const { q, page, limit } = query;
    const filter = { $text: { $search: q } };
    const skip = (page - 1) * limit;

    const [movies, total] = await Promise.all([
        Movie.find(filter, { score: { $meta: 'textScore' } })
            .sort({ score: { $meta: 'textScore' } })
            .skip(skip)
            .limit(limit)
            .lean(),
        Movie.countDocuments(filter),
    ]);

    return {
        movies,
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};