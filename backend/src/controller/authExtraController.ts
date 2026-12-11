import { createHash, randomBytes } from 'node:crypto';
import type { RequestHandler } from 'express';
import argon2 from 'argon2';
import { z } from 'zod';
import AuthToken from '../models/AuthToken';
import OAuthAccount from '../models/OAuthAccount';
import User from '../models/User';
import { setRefreshCookie } from '../utils/refreshCookie';
import { generateAccessToken } from '../utils/generateAccessToken';
import { generateRefreshToken } from '../utils/generateRefreshToken';
import { AppError } from '../utils/appError';
import { userRole, userStatus } from '../utils/constants';
import { requireUserId } from '../middleware/authMiddleware';
import { sendPasswordResetEmail, sendVerificationEmail } from '../utils/email';

const tokenHash = (token: string): string => createHash('sha256').update(token).digest('hex');
const emailSchema = z.object({ email: z.string().trim().toLowerCase().pipe(z.email()) });
const opaqueTokenSchema = z.object({ token: z.string().min(32).max(256) });

export const createVerificationToken = async (userId: string, email: string): Promise<void> => {
    const token = randomBytes(32).toString('hex');
    await User.updateOne(
        { _id: userId },
        { $set: { verifyTokenHash: tokenHash(token), verifyTokenExpires: new Date(Date.now() + 24 * 60 * 60_000) } },
    );
    await sendVerificationEmail(email, token);
};

export const verifyEmail: RequestHandler = async (req, res, next) => {
    try {
        const { token } = opaqueTokenSchema.parse(req.body);
        const user = await User.findOneAndUpdate(
            { verifyTokenHash: tokenHash(token), verifyTokenExpires: { $gt: new Date() }, emailVerified: false },
            { $set: { emailVerified: true, verifyTokenHash: null, verifyTokenExpires: null } },
            { returnDocument: 'after' },
        );
        if (!user) throw new AppError('Verification token is invalid or expired', 400);
        res.json({ data: { emailVerified: true }, message: 'Email verified' });
    } catch (error) {
        next(error);
    }
};

export const resendVerification: RequestHandler = async (req, res, next) => {
    try {
        const { email } = emailSchema.parse(req.body);
        const user = await User.findOne({ email, status: userStatus.active, emailVerified: false }).select('_id');
        if (user) await createVerificationToken(String(user._id), email);
        res.json({ message: 'If the account can be verified, instructions will be sent.' });
    } catch (error) {
        next(error);
    }
};

export const forgotPassword: RequestHandler = async (req, res, next) => {
    try {
        const { email } = emailSchema.parse(req.body);
        const user = await User.findOne({ email, status: userStatus.active }).select('_id');
        if (user) {
            const token = randomBytes(32).toString('hex');
            await AuthToken.create({
                userId: user._id,
                purpose: 'PASSWORD_RESET',
                tokenHash: tokenHash(token),
                expiresAt: new Date(Date.now() + 60 * 60_000),
            });
            await sendPasswordResetEmail(email, token);
        }
        res.json({ message: 'If the account exists, password reset instructions will be sent.' });
    } catch (error) {
        next(error);
    }
};

export const resetPassword: RequestHandler = async (req, res, next) => {
    try {
        const { token } = opaqueTokenSchema.parse(req.body);
        const { password } = z.object({ password: z.string().min(8).max(72) }).parse(req.body);
        const hashed = tokenHash(token);
        const authToken = await AuthToken.findOne({
            purpose: 'PASSWORD_RESET',
            tokenHash: hashed,
            usedAt: null,
            expiresAt: { $gt: new Date() },
        });
        if (!authToken) throw new AppError('Reset token is invalid or expired', 400);
        const passwordHash = await argon2.hash(password);
        const session = await User.startSession();
        try {
            await session.withTransaction(async () => {
                const consumed = await AuthToken.updateOne(
                    { _id: authToken._id, usedAt: null, expiresAt: { $gt: new Date() } },
                    { $set: { usedAt: new Date() } },
                    { session },
                );
                if (consumed.modifiedCount !== 1) throw new AppError('Reset token is invalid or expired', 400);
                const updated = await User.updateOne(
                    { _id: authToken.userId, status: userStatus.active },
                    { $set: { passwordHash }, $inc: { tokenVersion: 1 } },
                    { session },
                );
                if (updated.modifiedCount !== 1) throw new AppError('User account is unavailable', 404);
            });
        } finally {
            await session.endSession();
        }
        res.json({ message: 'Password reset successfully' });
    } catch (error) {
        next(error);
    }
};

const googlePayloadSchema = z.object({
    sub: z.string().min(1),
    email: z.string().email(),
    email_verified: z.union([z.literal('true'), z.literal(true)]),
    name: z.string().min(2).max(60).optional(),
    aud: z.string(),
});

export const googleLogin: RequestHandler = async (req, res, next) => {
    try {
        const { idToken } = z.object({ idToken: z.string().min(20).max(10_000) }).parse(req.body);
        const clientId = process.env.GOOGLE_CLIENT_ID;
        if (!clientId) throw new AppError('Google sign-in is not configured', 503);
        const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
        if (!response.ok) throw new AppError('Google sign-in token is invalid', 401);
        const payload = googlePayloadSchema.parse(await response.json());
        if (payload.aud !== clientId || !payload.email_verified) throw new AppError('Google sign-in token is invalid', 401);
        const account = await OAuthAccount.findOne({ provider: 'GOOGLE', providerSubject: payload.sub });
        let user = account ? await User.findById(account.userId).select('+tokenVersion') : null;
        if (!user) {
            user = await User.findOne({ email: payload.email.toLowerCase() }).select('+tokenVersion');
            if (!user) {
                user = await User.create({
                    name: payload.name || payload.email.split('@')[0] || 'QueueSkip User',
                    email: payload.email.toLowerCase(),
                    emailVerified: true,
                });
            } else if (!user.emailVerified) {
                user.emailVerified = true;
                await user.save();
            }
            await OAuthAccount.updateOne(
                { provider: 'GOOGLE', providerSubject: payload.sub },
                { $setOnInsert: { userId: user._id, provider: 'GOOGLE', providerSubject: payload.sub } },
                { upsert: true },
            );
        }
        if (!user || user.status !== userStatus.active) throw new AppError('Account is suspended', 403);
        const tokenVersion = user.tokenVersion ?? 0;
        const accessToken = generateAccessToken(String(user._id), user.role, tokenVersion);
        setRefreshCookie(res, generateRefreshToken(String(user._id), tokenVersion));
        res.json({
            data: {
                name: user.name,
                email: user.email,
                accessToken,
            },
            message: 'Login successful',
        });
    } catch (error) {
        next(error);
    }
};

export const deleteMyAccount: RequestHandler = async (req, res, next) => {
    try {
        const userId = requireUserId(req);
        const user = await User.findById(userId).select('+tokenVersion');
        if (!user) throw new AppError('User not found', 404);
        const email = `deleted+${userId}@deleted.invalid`;
        await User.updateOne(
            { _id: userId },
            {
                $set: {
                    name: 'Deleted user',
                    email,
                    passwordHash: null,
                    status: userStatus.deleted,
                    emailVerified: false,
                    verifyTokenHash: null,
                    verifyTokenExpires: null,
                },
                $inc: { tokenVersion: 1 },
            },
        );
        await Promise.all([
            (await import('../models/Watchlist')).default.deleteMany({ userId }),
            (await import('../models/UserMovieSignal')).default.deleteMany({ userId }),
            OAuthAccount.deleteMany({ userId }),
            AuthToken.deleteMany({ userId }),
        ]);
        res.json({ message: 'Account deleted' });
    } catch (error) {
        next(error);
    }
};
