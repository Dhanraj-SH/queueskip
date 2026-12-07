import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const reviewReportSchema = new Schema(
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
        reason: {
            type: String,
            required: true,
            trim: true,
        },
        note: {
            type: String,
            trim: true,
            maxlength: 1000,
        },
        status: {
            type: String,
            enum: ['OPEN', 'RESOLVED'],
            default: 'OPEN',
        },
    },
    { timestamps: true },
);

reviewReportSchema.index({ reviewId: 1, userId: 1 }, { unique: true });
reviewReportSchema.index({ status: 1, createdAt: 1 });

export type ReviewReportRecord = InferSchemaType<typeof reviewReportSchema>;

const ReviewReport = mongoose.model<ReviewReportRecord>('ReviewReport', reviewReportSchema);

export default ReviewReport;
