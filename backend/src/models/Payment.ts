import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const paymentSchema = new Schema(
    {
        orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
        provider: { type: String, enum: ['FAKE'], required: true },
        providerOrderId: { type: String, required: true, unique: true },
        providerPaymentId: { type: String, default: null },
        amountMinor: { type: Number, required: true, min: 0 },
        status: { type: String, enum: ['CREATED', 'SUCCEEDED', 'FAILED'], required: true },
    },
    { timestamps: true },
);

paymentSchema.index({ orderId: 1 }, { unique: true });

export type PaymentRecord = InferSchemaType<typeof paymentSchema>;
export default mongoose.model<PaymentRecord>('Payment', paymentSchema);
