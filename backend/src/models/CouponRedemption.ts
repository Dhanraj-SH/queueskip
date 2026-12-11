import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const couponRedemptionSchema = new Schema(
    {
        couponId: { type: Schema.Types.ObjectId, ref: 'Coupon', required: true },
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
        status: { type: String, enum: ['RESERVED', 'COMMITTED', 'RELEASED'], required: true },
        isActive: { type: Boolean, default: true },
    },
    { timestamps: true },
);

couponRedemptionSchema.index(
    { couponId: 1, userId: 1 },
    { unique: true, partialFilterExpression: { isActive: true } },
);
couponRedemptionSchema.index({ orderId: 1, isActive: 1 });

export type CouponRedemptionRecord = InferSchemaType<typeof couponRedemptionSchema>;
export default mongoose.model<CouponRedemptionRecord>('CouponRedemption', couponRedemptionSchema);
