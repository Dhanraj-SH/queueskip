import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const theatreSchema = new Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 120 },
        city: { type: String, required: true, trim: true, maxlength: 100 },
        address: { type: String, required: true, trim: true, maxlength: 500 },
        managerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    },
    { timestamps: true },
);

theatreSchema.index({ managerId: 1, city: 1 });

export type TheatreRecord = InferSchemaType<typeof theatreSchema>;
export default mongoose.model<TheatreRecord>('Theatre', theatreSchema);
