import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const orderSchema = new Schema(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        showId: { type: Schema.Types.ObjectId, ref: 'Show', required: true },
        holdId: { type: String, required: true },
        items: [{
            showSeatId: { type: Schema.Types.ObjectId, ref: 'ShowSeat', required: true },
            seatLabel: { type: String, required: true },
            priceMinor: { type: Number, required: true, min: 0 },
        }],
        snapshot: {
            movieTitle: { type: String, required: true },
            theatreName: { type: String, required: true },
            screenName: { type: String, required: true },
            startsAt: { type: Date, required: true },
        },
        subtotalMinor: { type: Number, required: true, min: 0 },
        feeMinor: { type: Number, required: true, min: 0 },
        discountMinor: { type: Number, default: 0, min: 0 },
        totalMinor: { type: Number, required: true, min: 0 },
        couponId: { type: Schema.Types.ObjectId, ref: 'Coupon', default: null },
        couponCode: { type: String, default: null },
        status: {
            type: String,
            enum: ['PENDING_PAYMENT', 'PAID', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'REFUND_PENDING'],
            required: true,
        },
        expiresAt: { type: Date, required: true },
        history: [{
            status: { type: String, required: true },
            at: { type: Date, required: true },
            note: { type: String, required: true },
        }],
    },
    { timestamps: true },
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ showId: 1, status: 1 });
orderSchema.index({ status: 1, expiresAt: 1 });

export type OrderRecord = InferSchemaType<typeof orderSchema>;
export default mongoose.model<OrderRecord>('Order', orderSchema);
