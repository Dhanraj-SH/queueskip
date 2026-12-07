import { z } from 'zod';
import { movieGenres } from '../utils/genres';
import { movieStatus, type MovieStatus } from '../utils/constants';
import { movieLanguages } from '../utils/languages';
import { movieCertifications } from '../utils/certifications';
import { paginationSchema, validateObjectId } from './common';

const movieStatusValues = Object.values(movieStatus) as [MovieStatus, ...MovieStatus[]];

export const listMovieQuerySchema = paginationSchema.extend({
    q: z.preprocess(
        (value) => (typeof value === 'string' ? value.trim() || undefined : value),
        z.string().min(1).max(100).optional(),
    ),
    genre: z.enum(movieGenres).optional(),
    language: z.preprocess(
        (value) => (typeof value === 'string' ? value.trim().toLowerCase() || undefined : value),
        z.enum(movieLanguages).optional(),
    ),
    certification: z.preprocess(
        (value) => (typeof value === 'string' ? value.trim().toUpperCase() || undefined : value),
        z.enum(movieCertifications).optional(),
    ),
    status: z.enum(movieStatusValues).optional(),
    sortBy: z.enum(['ratingAvg', 'ratingCount', 'releaseDate', 'createdAt', 'title']).default('releaseDate'),
    order: z.enum(['asc', 'desc']).default('desc'),
});

export const searchMovieQuerySchema = paginationSchema.extend({
    q: z.preprocess(
        (value) => (typeof value === 'string' ? value.trim() : value),
        z.string().min(1).max(100),
    ),
});

export const createMovieSchema = z.object({
    title: z.string().trim().min(1).max(200),
    synopsis: z.string().trim().min(5).max(3000),
    runtimeMin: z.number().int().min(1),
    language: z.preprocess(
        (value) => (typeof value === 'string' ? value.trim().toLowerCase() : value),
        z.enum(movieLanguages),
    ),
    releaseDate: z.coerce.date(),
    certification: z.preprocess(
        (value) => (typeof value === 'string' ? value.trim().toUpperCase() : value),
        z.enum(movieCertifications),
    ),
    posterUrl: z
        .string()
        .trim()
        .max(2048)
        .url()
        .refine((value) => /^https?:\/\//i.test(value), {
            message: 'posterUrl must be an HTTP or HTTPS URL',
        })
        .nullable()
        .optional(),
    trailerUrl: z
        .string()
        .trim()
        .max(2048)
        .url()
        .refine((value) => /^https?:\/\//i.test(value), {
            message: 'trailerUrl must be an HTTP or HTTPS URL',
        })
        .nullable()
        .optional(),
    status: z.preprocess(
        (value) => (typeof value === 'string' ? value.trim().toUpperCase() : value),
        z.enum(movieStatusValues),
    ),
    genres: z
        .array(z.enum(movieGenres))
        .min(1)
        .max(6)
        .refine((genres) => new Set(genres).size === genres.length, {
            message: 'Genres must not contain duplicates',
        }),
}).strict();

export const updateMovieSchema = z.object({
    title: z.string().trim().min(1).max(200).optional(),
    synopsis: z.string().trim().min(5).max(3000).optional(),
    runtimeMin: z.number().int().min(1).optional(),
    language: z.preprocess(
        (value) => (typeof value === 'string' ? value.trim().toLowerCase() : value),
        z.enum(movieLanguages),
    ).optional(),
    releaseDate: z.coerce.date().optional(),
    certification: z.preprocess(
        (value) => (typeof value === 'string' ? value.trim().toUpperCase() : value),
        z.enum(movieCertifications),
    ).optional(),
    posterUrl: z
        .string()
        .trim()
        .max(2048)
        .url()
        .refine((value) => /^https?:\/\//i.test(value), {
            message: 'posterUrl must be an HTTP or HTTPS URL',
        })
        .nullable()
        .optional(),
    trailerUrl: z
        .string()
        .trim()
        .max(2048)
        .url()
        .refine((value) => /^https?:\/\//i.test(value), {
            message: 'trailerUrl must be an HTTP or HTTPS URL',
        })
        .nullable()
        .optional(),
    status: z.preprocess(
        (value) => (typeof value === 'string' ? value.trim().toUpperCase() : value),
        z.enum(movieStatusValues),
    ).optional(),
    genres: z
        .array(z.enum(movieGenres))
        .min(1)
        .max(6)
        .refine((genres) => new Set(genres).size === genres.length, {
            message: 'Genres must not contain duplicates',
        })
        .optional(),
})
    .strict()
    .refine((data) => Object.keys(data).length > 0, {
        message: 'At least one field must be provided',
    });

export const setMovieCastSchema = z.object({
    cast: z.array(
        z.object({
            personId: validateObjectId,
            characterName: z.string().trim().min(1),
            billingOrder: z.number().int().min(0),
        }).strict(),
    ).max(50),
    crew: z.array(
        z.object({
            personId: validateObjectId,
            job: z.string().trim().min(1),
        }).strict(),
    ).max(20),
}).strict();

export type ListMovieQuery = z.infer<typeof listMovieQuerySchema>;
export type SearchMovieQuery = z.infer<typeof searchMovieQuerySchema>;
export type CreateMovieData = z.infer<typeof createMovieSchema>;
export type UpdateMovieData = z.infer<typeof updateMovieSchema>;
export type SetMovieCastData = z.infer<typeof setMovieCastSchema>;