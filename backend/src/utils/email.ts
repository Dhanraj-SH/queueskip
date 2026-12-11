import nodemailer from 'nodemailer';
import { env } from '../config/env';

const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: false,
});

export const sendVerificationEmail = async (email: string, token: string): Promise<void> => {
    const frontendOrigin = env.COOKIE_ORIGINS.split(',')[0]?.trim() || 'http://localhost:5173';
    const url = `${frontendOrigin}/verify-email?token=${encodeURIComponent(token)}`;
    await transport.sendMail({
        from: env.MAIL_FROM,
        to: email,
        subject: 'Verify your QueueSkip account',
        text: `Verify your email address: ${url}`,
    });
};

export const sendPasswordResetEmail = async (email: string, token: string): Promise<void> => {
    const frontendOrigin = env.COOKIE_ORIGINS.split(',')[0]?.trim() || 'http://localhost:5173';
    const url = `${frontendOrigin}/reset-password?token=${encodeURIComponent(token)}`;
    await transport.sendMail({
        from: env.MAIL_FROM,
        to: email,
        subject: 'Reset your QueueSkip password',
        text: `Reset your password: ${url}`,
    });
};
