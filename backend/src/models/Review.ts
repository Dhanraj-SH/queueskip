import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const reviewSchema = new Schema(
    {
        movieId: {
            type: Schema.Types.ObjectId,
            ref: 'Movie',
            required: true,
        },
        userId: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        userName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 60,
        },
        rating: {
            type: Number,
            required: true,
            min: 1,
            max: 10,
            validate: Number.isInteger,
        },
        title: {
            type: String,
            trim: true,
            maxlength: 100,
        },
        body: {
            type: String,
            trim: true,
            maxlength: 2000,
        },
        helpfulCount: {
            type: Number,
            default: 0,
            min: 0,
            validate: Number.isInteger,
        },
        reportCount: {
            type: Number,
            default: 0,
            min: 0,
            validate: Number.isInteger,
        },
        verifiedViewer: {
            type: Boolean,
            default: false,
        },
        status: {
            type: String,
            enum: ['VISIBLE', 'HIDDEN'],
            default: 'VISIBLE',
        },
    },
    { timestamps: true },
);

reviewSchema.index({ movieId: 1, userId: 1 }, { unique: true });
reviewSchema.index({ movieId: 1, status: 1, createdAt: -1 });
reviewSchema.index({ movieId: 1, status: 1, helpfulCount: -1 });
reviewSchema.index({ userId: 1, createdAt: -1 });
reviewSchema.index(
    { status: 1, reportCount: -1 },
    { partialFilterExpression: { reportCount: { $gt: 0 } } },
);

export type ReviewRecord = InferSchemaType<typeof reviewSchema>;

const Review = mongoose.model<ReviewRecord>('Review', reviewSchema);

export default Review;
