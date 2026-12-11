import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const sectionSchema = new Schema(
    {
        tier: { type: String, required: true, trim: true, maxlength: 40 },
        rows: { type: Number, required: true, min: 1, max: 26 },
        seatsPerRow: { type: Number, required: true, min: 1, max: 40 },
    },
    { _id: false },
);

const screenSchema = new Schema(
    {
        theatreId: { type: Schema.Types.ObjectId, ref: 'Theatre', required: true },
        name: { type: String, required: true, trim: true, maxlength: 100 },
        layout: {
            type: [sectionSchema],
            required: true,
            validate: {
                validator: (sections: unknown[]) => sections.length > 0 && sections.length <= 20,
                message: 'A screen must have between 1 and 20 sections',
            },
        },
        totalSeats: { type: Number, required: true, min: 1 },
        showWriteVersion: { type: Number, default: 0, select: false },
    },
    { timestamps: true },
);

screenSchema.index({ theatreId: 1, name: 1 }, { unique: true });

export type ScreenRecord = InferSchemaType<typeof screenSchema>;
export default mongoose.model<ScreenRecord>('Screen', screenSchema);
