import { z } from 'zod';
import { paginationSchema } from './common';

export const createPersonSchema = z.object({
    name: z.string().trim().min(2).max(60),
    bio: z.string().trim().min(2).max(500).nullable().optional(),
    photoUrl: z
        .string()
        .trim()
        .max(2048)
        .refine((value) => /^https?:\/\//i.test(value), {
            message: 'photoUrl must be an HTTP or HTTPS URL',
        })
        .nullable()
        .optional(),
    birthDate: z
        .coerce
        .date()
        .transform(
            (date) =>
                new Date(
                    Date.UTC(
                        date.getUTCFullYear(),
                        date.getUTCMonth(),
                        date.getUTCDate(),
                    ),
                ),
        )
        .refine((date) => date.getTime() <= Date.now(), {
            message: 'birthDate cannot be in the future',
        })
        .nullable()
        .optional(),
});


export const listPeopleQuerySchema = paginationSchema.extend({
    q: z.preprocess(
        (value) => (typeof value === 'string' ? value.trim() || undefined : value),
        z.string().min(1).max(100).optional(),
    ),
});

export const updatePersonSchema = z.object({
    name: z.string().trim().min(2).max(60).optional(),
    bio: z.string().trim().min(2).max(500).nullable().optional(),
    photoUrl: z
        .string()
        .trim()
        .max(2048)
        .refine((value) => /^https?:\/\//i.test(value), {
            message: 'photoUrl must be an HTTP or HTTPS URL',
        })
        .nullable()
        .optional(),
    birthDate: z
        .coerce
        .date()
        .transform(
            (date) =>
                new Date(
                    Date.UTC(
                        date.getUTCFullYear(),
                        date.getUTCMonth(),
                        date.getUTCDate(),
                    ),
                ),
        )
        .refine((date) => date.getTime() <= Date.now(), {
            message: 'birthDate cannot be in the future',
        })
        .nullable()
        .optional(),
}).refine(
    (data) => Object.values(data).some((value) => value !== undefined),
    { message: 'At least one field must be provided' },
);

export type CreatePersonData = z.infer<typeof createPersonSchema>;
export type ListPeopleQuery = z.infer<typeof listPeopleQuerySchema>;
export type UpdatePersonData = z.infer<typeof updatePersonSchema>;