import { z } from 'zod';
import { paginationSchema } from './common';

export const listReviewQuerySchema = paginationSchema.extend({
    sort: z.preprocess(
        (value) => (typeof value === 'string' ? value.trim().toLowerCase() : value),
        z.enum(['recent', 'helpful', 'rating']).default('recent'),
    ),
});

export type ListReviewQuery = z.infer<typeof listReviewQuerySchema>;