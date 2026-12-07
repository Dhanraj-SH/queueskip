import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const showStatus = ['SCHEDULED', 'ON_SALE', 'CANCELLED', 'COMPLETED'] as const;

const priceTierSchema = new Schema(
    {
        tier: {
            type: String,
            required: true,
            trim: true,
        },
        priceMinor: {
            type: Number,
            required: true,
            min: 0,
            validate: Number.isInteger,
        },
    },
    { _id: false },
);

const showSchema = new Schema(
    {
        movieId: {
            type: Schema.Types.ObjectId,
            ref: 'Movie',
            required: true,
        },
        screenId: {
            type: Schema.Types.ObjectId,
            ref: 'Screen',
            required: true,
        },
        theatreId: {
            type: Schema.Types.ObjectId,
            ref: 'Theatre',
            required: true,
        },
        startsAt: {
            type: Date,
            required: true,
        },
        endsAt: {
            type: Date,
            required: true,
        },
        status: {
            type: String,
            enum: showStatus,
            required: true,
        },
        highDemand: {
            type: Boolean,
            default: false,
        },
        priceTiers: {
            type: [priceTierSchema],
            required: true,
            validate: {
                validator: (tiers: unknown[]) => tiers.length <= 6,
                message: 'A show can have at most 6 price tiers',
            },
        },
        currency: {
            type: String,
            default: 'INR',
            uppercase: true,
            trim: true,
        },
        seatCounts: {
            total: {
                type: Number,
                required: true,
                min: 0,
                validate: Number.isInteger,
            },
            sold: {
                type: Number,
                default: 0,
                min: 0,
                validate: Number.isInteger,
            },
        },
    },
    { timestamps: true },
);

showSchema.index({ movieId: 1, status: 1, startsAt: 1 });
showSchema.index({ theatreId: 1, startsAt: 1 });
showSchema.index({ screenId: 1, startsAt: 1 });

export type ShowRecord = InferSchemaType<typeof showSchema>;

const Show = mongoose.model<ShowRecord>('Show', showSchema);

export default Show;
