import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const showSeatSchema = new Schema(
    {
        showId: { type: Schema.Types.ObjectId, ref: 'Show', required: true },
        seatLabel: { type: String, required: true, trim: true },
        rowLabel: { type: String, required: true },
        seatNumber: { type: Number, required: true, min: 1 },
        tier: { type: String, required: true },
        priceMinor: { type: Number, required: true, min: 0, validate: Number.isInteger },
        status: { type: String, enum: ['AVAILABLE', 'SOLD'], default: 'AVAILABLE' },
        expireAt: { type: Date, required: true },
    },
    { timestamps: true },
);

showSeatSchema.index({ showId: 1, seatLabel: 1 }, { unique: true });
showSeatSchema.index({ showId: 1, status: 1 });
showSeatSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

export type ShowSeatRecord = InferSchemaType<typeof showSeatSchema>;
export default mongoose.model<ShowSeatRecord>('ShowSeat', showSeatSchema);
