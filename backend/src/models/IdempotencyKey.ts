import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const idempotencyKeySchema = new Schema(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        key: { type: String, required: true },
        requestHash: { type: String, required: true },
        response: { type: Schema.Types.Mixed, default: null },
        status: { type: String, enum: ['PROCESSING', 'COMPLETED'], default: 'PROCESSING' },
        expireAt: { type: Date, required: true },
    },
    { timestamps: true },
);

idempotencyKeySchema.index({ userId: 1, key: 1 }, { unique: true });
idempotencyKeySchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

export type IdempotencyKeyRecord = InferSchemaType<typeof idempotencyKeySchema>;
export default mongoose.model<IdempotencyKeyRecord>('IdempotencyKey', idempotencyKeySchema);
