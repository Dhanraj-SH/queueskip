import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const userMovieSignalSchema = new Schema(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        movieId: { type: Schema.Types.ObjectId, ref: 'Movie', required: true },
        signalId: { type: String, required: true },
        type: { type: String, enum: ['VIEW', 'WATCHLIST', 'BOOKED', 'RATED_HIGH', 'RATED_LOW'], required: true },
        weight: { type: Number, required: true },
        createdAt: { type: Date, default: Date.now },
    },
    { timestamps: false },
);

userMovieSignalSchema.index({ userId: 1, signalId: 1 }, { unique: true });
userMovieSignalSchema.index({ userId: 1, createdAt: -1 });

export type UserMovieSignalRecord = InferSchemaType<typeof userMovieSignalSchema>;
export default mongoose.model<UserMovieSignalRecord>('UserMovieSignal', userMovieSignalSchema);
