import type { LoginUserData, RegisterUserData } from '../validators/auth';
import argon2 from 'argon2';
import { userStatus } from '../utils/constants';
import { createUserByData, findUserByEmail, findUserByEmailForLogin, findUserById, incrementTokenVersion, type UserDocument, } from '../repositories/userRepositories';
import { AppError } from '../utils/appError';
import { generateAccessToken } from '../utils/generateAccessToken';
import { generateRefreshToken } from '../utils/generateRefreshToken';
import { verifyRefreshToken } from '../utils/verifyRefreshToken';

const issueToken = (user: UserDocument) => {
    return {
        user: {
            name: user.name,
            email: user.email,
        },
        accessToken: generateAccessToken(user.id, user.role, user.tokenVersion),
        refreshToken: generateRefreshToken(user.id, user.tokenVersion),
    };
};

export const createUserService = async (userData: RegisterUserData) => {
    const user = await findUserByEmail(userData.email);

    if (user) {
        throw new AppError('Email already registered', 409);
    }

    const passwordHash = await argon2.hash(userData.password);
    try {
        return await createUserByData({
            name: userData.name,
            email: userData.email,
            passwordHash,
        });
    } catch (error) {
        if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
            throw new AppError('Email already registered', 409);
        }
        throw error;
    }
};

export const loginUserService = async (loginData: LoginUserData) => {
    const user = await findUserByEmailForLogin(loginData.email);

    if (!user?.passwordHash) {
        throw new AppError('Invalid credentials', 401);
    }

    if (user.status === userStatus.suspended) {
        throw new AppError('Account is suspended', 403);
    }

    if (user.status !== userStatus.active) {
        throw new AppError('Invalid credentials', 401);
    }

    const passwordValid = await argon2.verify(user.passwordHash, loginData.password);

    if (!passwordValid) {
        throw new AppError('Invalid credentials', 401);
    }

    user.lastLoginAt = new Date();
    await user.save();

    return issueToken(user);
};

export const refreshSessionService = async (refreshToken: string): Promise<string> => {
    const decoded = verifyRefreshToken(refreshToken);
    const user = await findUserById(decoded.userId);

    if (!user || user.tokenVersion !== decoded.tokenVersion || user.status !== userStatus.active) {
        throw new AppError('Refresh token is no longer valid', 401);
    }

    return generateAccessToken(user._id.toString(), user.role, user.tokenVersion);
};

export const logoutSessionService = async (refreshToken: string | undefined): Promise<void> => {
    if (!refreshToken) {
        return;
    }

    let decoded: ReturnType<typeof verifyRefreshToken>;

    try {
        decoded = verifyRefreshToken(refreshToken);
    } catch {
        return;
    }

    const user = await findUserById(decoded.userId);

    if (user && user.tokenVersion === decoded.tokenVersion) {
        await incrementTokenVersion(user._id.toString());
    }
};

export const fetchUserService = async (userId: string) => {
    const user = await findUserById(userId);

    if (!user || user.status !== userStatus.active) {
        throw new AppError('User not found', 404);
    }

    return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        emailVerified: user.emailVerified,
    };
};
