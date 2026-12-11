import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const offerSchema = new Schema(
    {
        title: { type: String, required: true, trim: true, maxlength: 160 },
        description: { type: String, default: '', maxlength: 1000 },
        startsAt: { type: Date, required: true },
        endsAt: { type: Date, required: true },
        enabled: { type: Boolean, default: true },
        couponId: { type: Schema.Types.ObjectId, ref: 'Coupon', default: null },
    },
    { timestamps: true },
);

offerSchema.index({ enabled: 1, startsAt: 1, endsAt: 1 });

export type OfferRecord = InferSchemaType<typeof offerSchema>;
export default mongoose.model<OfferRecord>('Offer', offerSchema);
