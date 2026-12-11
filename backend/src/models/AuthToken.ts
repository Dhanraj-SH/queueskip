import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const authTokenSchema = new Schema(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        purpose: { type: String, enum: ['PASSWORD_RESET'], required: true },
        tokenHash: { type: String, required: true, unique: true },
        expiresAt: { type: Date, required: true },
        usedAt: { type: Date, default: null },
    },
    { timestamps: true },
);

authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type AuthTokenRecord = InferSchemaType<typeof authTokenSchema>;
export default mongoose.model<AuthTokenRecord>('AuthToken', authTokenSchema);
