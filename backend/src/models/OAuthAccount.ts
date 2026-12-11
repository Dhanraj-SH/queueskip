import mongoose, { Schema } from 'mongoose';
import type { InferSchemaType } from 'mongoose';

const oauthAccountSchema = new Schema(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        provider: { type: String, enum: ['GOOGLE'], required: true },
        providerSubject: { type: String, required: true },
    },
    { timestamps: true },
);

oauthAccountSchema.index({ provider: 1, providerSubject: 1 }, { unique: true });
oauthAccountSchema.index({ userId: 1, provider: 1 }, { unique: true });

export type OAuthAccountRecord = InferSchemaType<typeof oauthAccountSchema>;
export default mongoose.model<OAuthAccountRecord>('OAuthAccount', oauthAccountSchema);
