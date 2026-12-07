import type { RequestHandler } from 'express';
import { createMovieService, deleteMovieService, fetchMovieService, listMovieService, searchMoviesService, setMovieCastService, updateMovieService } from '../service/movieService';
import { createMovieSchema, listMovieQuerySchema, searchMovieQuerySchema, setMovieCastSchema, updateMovieSchema } from '../validators/movie';
import { validateObjectId } from '../validators/common';

export const createMovie: RequestHandler = async (req, res, next): Promise<void> => {
    try {
        const movie = await createMovieService(createMovieSchema.parse(req.body));

        res.status(201).json({ movie });
    } catch (error) {
        next(error);
    }
};

export const updateMovie: RequestHandler = async (req, res, next): Promise<void> => {
    try {
        const movie = await updateMovieService(
            validateObjectId.parse(req.params.id),
            updateMovieSchema.parse(req.body),
        );

        res.status(200).json({ movie });
    } catch (error) {
        next(error);
    }
};

export const setMovieCast: RequestHandler = async (req, res, next): Promise<void> => {
    try {
        const movie = await setMovieCastService(
            validateObjectId.parse(req.params.id),
            setMovieCastSchema.parse(req.body),
        );

        res.status(200).json({ movie });
    } catch (error) {
        next(error);
    }
};

export const deleteMovie: RequestHandler = async (req, res, next): Promise<void> => {
    try {
        const movie = await deleteMovieService(validateObjectId.parse(req.params.id));

        res.status(200).json({
            movie
        });
    } catch(error) {
        next(error);
    }
};

export const getMovieList: RequestHandler = async (req, res, next): Promise<void> => {
    try{
        const { movie, meta } = await listMovieService(listMovieQuerySchema.parse(req.query));
    
        res.status(200).json({
            movie,
            meta,
        });
    } catch(error) {
        next(error);
    }
};

export const getMovie: RequestHandler = async (req, res, next): Promise<void> => {
    try {
        const movieId = validateObjectId.parse(req.params.id);
        const movie = await fetchMovieService(movieId);
    
        if(!movie){
            res.status(404).json({
                message: "Movie not found"
            });

            return;
        }

        res.status(200).json({
            movie
        });
    } catch(error) {
        next(error);
    }
};

export const searchMovies: RequestHandler = async (req, res, next): Promise<void> => {
    try {
        const result = await searchMoviesService(searchMovieQuerySchema.parse(req.query));

        res.status(200).json(result);
    } catch (error) {
        next(error);
    }
};