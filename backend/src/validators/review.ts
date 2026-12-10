import { z } from 'zod';
import { paginationSchema } from './common';

export const listReviewQuerySchema = paginationSchema.extend({
    sort: z.preprocess(
        (value) => (typeof value === 'string' ? value.trim().toLowerCase() : value),
        z.enum(['recent', 'helpful', 'rating']).default('recent'),
    ),
});

export const saveMyReviewSchema = z.object({
    rating: z.number().int().min(1).max(10),
    title: z.string().trim().max(100).optional(),
    body: z.string().trim().max(2000).optional(),
}).strict();

export const reportReviewSchema = z.object({
    reason: z.string().trim().min(1).max(100),
    note: z.string().trim().max(1000).optional(),
}).strict();

export type ListReviewQuery = z.infer<typeof listReviewQuerySchema>;
export type SaveMyReviewData = z.infer<typeof saveMyReviewSchema>;
export type ReportReviewData = z.infer<typeof reportReviewSchema>;