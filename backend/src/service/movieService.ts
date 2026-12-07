import mongoose from 'mongoose';
import { createMovie, deleteMovieById, getMovieById, listMovie, searchMovies, setMovieCastById, updateMovieById } from '../repositories/movieRepositories';
import { AppError } from '../utils/appError';
import type { CreateMovieData, ListMovieQuery, SearchMovieQuery, SetMovieCastData, UpdateMovieData } from '../validators/movie';

export const createMovieService = async (movieData: CreateMovieData) => {
    return await createMovie(movieData);
};

export const updateMovieService = async (movieId: string, movieData: UpdateMovieData) => {
    const movie = await updateMovieById(movieId, movieData);

    if (!movie) {
        throw new AppError('Movie not found', 404);
    }

    return movie;
};

export const setMovieCastService = async (movieId: string, castData: SetMovieCastData) => {
    const session = await mongoose.startSession();

    try {
        const result = await session.withTransaction(() =>
            setMovieCastById(movieId, castData, session),
        );

        if (!result) {
            throw new AppError('Movie cast update did not complete', 500);
        }

        if (result.status === 'not-found') {
            throw new AppError('Movie not found', 404);
        }

        if (result.status === 'missing-people') {
            throw new AppError('One or more cast or crew people do not exist', 400);
        }

        return result.movie;
    } finally {
        await session.endSession();
    }
};

export const deleteMovieService = async (movieId: string) => {
    const session = await mongoose.startSession();

    try {
        const result = await session.withTransaction(() => deleteMovieById(movieId, session));

        if (!result) {
            throw new AppError('Movie deletion did not complete', 500);
        }

        if (result.status === 'not-found') {
            throw new AppError('Movie not found', 404);
        }

        if (result.status === 'has-shows') {
            throw new AppError('Movie has shows; set its status to ENDED instead', 409);
        }

        return result.movie;
    } finally {
        await session.endSession();
    }
};

export const listMovieService = async (query: ListMovieQuery) => {
    return await listMovie(query);
};

export const fetchMovieService = async (movieId: string) => {
    return await getMovieById(movieId);
};

export const searchMoviesService = async (query: SearchMovieQuery) => {
    return await searchMovies(query);
};