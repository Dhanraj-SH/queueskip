import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const watchlistSchema = new Schema(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        movieId: {
            type: Schema.Types.ObjectId,
            ref: 'Movie',
            required: true,
        },
    },
    {
        timestamps: { createdAt: true, updatedAt: false },
    },
);

watchlistSchema.index({ userId: 1, movieId: 1 }, { unique: true });
watchlistSchema.index({ userId: 1, createdAt: -1 });

export type WatchlistRecord = InferSchemaType<typeof watchlistSchema>;

const Watchlist = mongoose.model<WatchlistRecord>('Watchlist', watchlistSchema);

export default Watchlist;
