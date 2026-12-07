import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const reviewVoteSchema = new Schema(
    {
        reviewId: {
            type: Schema.Types.ObjectId,
            ref: 'Review',
            required: true,
        },
        userId: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
    },
    { timestamps: true },
);

reviewVoteSchema.index({ reviewId: 1, userId: 1 }, { unique: true });
reviewVoteSchema.index({ userId: 1 });

export type ReviewVoteRecord = InferSchemaType<typeof reviewVoteSchema>;

const ReviewVote = mongoose.model<ReviewVoteRecord>('ReviewVote', reviewVoteSchema);

export default ReviewVote;
