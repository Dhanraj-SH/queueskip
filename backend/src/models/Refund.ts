import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const refundSchema = new Schema(
    {
        orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
        paymentId: { type: Schema.Types.ObjectId, ref: 'Payment', required: true },
        amountMinor: { type: Number, required: true, min: 0 },
        status: { type: String, enum: ['PENDING', 'PROCESSING', 'FAILED', 'SUCCEEDED'], required: true },
        attempts: { type: Number, default: 0 },
        lastError: { type: String, default: null },
    },
    { timestamps: true },
);

refundSchema.index({ orderId: 1 }, { unique: true });
refundSchema.index({ status: 1, createdAt: -1 });

export type RefundRecord = InferSchemaType<typeof refundSchema>;
export default mongoose.model<RefundRecord>('Refund', refundSchema);
