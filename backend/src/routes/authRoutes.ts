import { Router } from 'express';
import { createUser, fetchUser, loginUser, logout, refresh } from '../controller/authController';
import { authenticate } from '../middleware/authMiddleware.js';
import { forgotPassword, googleLogin, resendVerification, resetPassword, verifyEmail } from '../controller/authExtraController';
import { rateLimit } from '../middleware/rateLimit';

const router = Router();

router.post('/register', rateLimit({ name: 'register', limit: 5, windowSeconds: 3600, failClosed: true }), createUser);
router.post('/login', rateLimit({ name: 'login', limit: 5, windowSeconds: 60, failClosed: true }), loginUser);
router.post('/refresh', rateLimit({ name: 'refresh', limit: 30, windowSeconds: 60 }), refresh);
router.post('/logout', logout);
router.get('/me', authenticate, fetchUser);
router.post('/verify-email', rateLimit({ name: 'verify-email', limit: 10, windowSeconds: 3600, failClosed: true }), verifyEmail);
router.post('/resend-verification', rateLimit({ name: 'resend-verification', limit: 3, windowSeconds: 3600, failClosed: true }), resendVerification);
router.post('/forgot-password', rateLimit({ name: 'forgot-password', limit: 3, windowSeconds: 3600, failClosed: true }), forgotPassword);
router.post('/reset-password', rateLimit({ name: 'reset-password', limit: 5, windowSeconds: 3600, failClosed: true }), resetPassword);
router.post('/google', rateLimit({ name: 'google', limit: 10, windowSeconds: 60, failClosed: true }), googleLogin);

export default router;
