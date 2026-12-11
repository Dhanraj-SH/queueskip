import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const paymentEventSchema = new Schema(
    {
        eventId: { type: String, required: true, unique: true },
        providerOrderId: { type: String, required: true },
        providerPaymentId: { type: String, required: true },
        status: { type: String, enum: ['succeeded', 'failed'], required: true },
        payloadHash: { type: String, required: true },
        processedAt: { type: Date, default: null },
    },
    { timestamps: true },
);

paymentEventSchema.index({ providerOrderId: 1, createdAt: -1 });

export type PaymentEventRecord = InferSchemaType<typeof paymentEventSchema>;
export default mongoose.model<PaymentEventRecord>('PaymentEvent', paymentEventSchema);
