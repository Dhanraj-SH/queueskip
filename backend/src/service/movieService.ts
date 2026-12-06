import { createMovie, getMovieById, listMovie, searchMovies, updateMovieById } from '../repositories/movieRepositories';
import { AppError } from '../utils/appError';
import type { CreateMovieData, ListMovieQuery, SearchMovieQuery, UpdateMovieData } from '../validators/movie';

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

export const listMovieService = async (query: ListMovieQuery) => {
    return await listMovie(query);
};

export const fetchMovieService = async (movieId: string) => {
    return await getMovieById(movieId);
};

export const searchMoviesService = async (query: SearchMovieQuery) => {
    return await searchMovies(query);
};