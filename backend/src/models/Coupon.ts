import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const couponSchema = new Schema(
    {
        code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 30 },
        type: { type: String, enum: ['PERCENT', 'FLAT'], required: true },
        value: { type: Number, required: true, min: 1 },
        validFrom: { type: Date, required: true },
        validTo: { type: Date, required: true },
        enabled: { type: Boolean, default: true },
        maxTotalUses: { type: Number, min: 1, default: null },
        usedCount: { type: Number, default: 0, min: 0 },
        maxDiscountMinor: { type: Number, min: 0, default: null },
        minOrderMinor: { type: Number, min: 0, default: 0 },
        firstBookingOnly: { type: Boolean, default: false },
        rules: {
            movieIds: [{ type: Schema.Types.ObjectId, ref: 'Movie' }],
            theatreIds: [{ type: Schema.Types.ObjectId, ref: 'Theatre' }],
            daysOfWeek: [{ type: Number, min: 0, max: 6 }],
            tiers: [{ type: String, trim: true }],
        },
    },
    { timestamps: true },
);

couponSchema.index({ enabled: 1, validFrom: 1, validTo: 1 });

export type CouponRecord = InferSchemaType<typeof couponSchema>;
export default mongoose.model<CouponRecord>('Coupon', couponSchema);
