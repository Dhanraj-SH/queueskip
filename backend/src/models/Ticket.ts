import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const ticketSchema = new Schema(
    {
        orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
        showId: { type: Schema.Types.ObjectId, ref: 'Show', required: true },
        showSeatId: { type: Schema.Types.ObjectId, ref: 'ShowSeat', required: true },
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        seatLabel: { type: String, required: true },
        ticketCode: { type: String, required: true, unique: true },
        usedAt: { type: Date, default: null },
        usedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
        cancelledAt: { type: Date, default: null },
    },
    { timestamps: true },
);

ticketSchema.index({ orderId: 1, showSeatId: 1 }, { unique: true });
ticketSchema.index({ showId: 1, usedAt: 1 });

export type TicketRecord = InferSchemaType<typeof ticketSchema>;
export default mongoose.model<TicketRecord>('Ticket', ticketSchema);
