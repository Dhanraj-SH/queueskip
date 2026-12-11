import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const outboxEventSchema = new Schema(
    {
        type: { type: String, required: true },
        payload: { type: Schema.Types.Mixed, required: true },
        published: { type: Boolean, default: false },
        attempts: { type: Number, default: 0 },
        availableAt: { type: Date, default: Date.now },
        processedAt: { type: Date, default: null },
    },
    { timestamps: true },
);

outboxEventSchema.index({ published: 1, availableAt: 1, createdAt: 1 });

export type OutboxEventRecord = InferSchemaType<typeof outboxEventSchema>;
export default mongoose.model<OutboxEventRecord>('OutboxEvent', outboxEventSchema);
