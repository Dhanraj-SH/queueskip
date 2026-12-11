import type { RequestHandler } from 'express';
import { criticalRedis } from '../config/redis';
import { AppError } from '../utils/appError';

type RateLimitOptions = {
    name: string;
    limit: number;
    windowSeconds: number;
    failClosed?: boolean;
    byUser?: boolean;
};

const incrementScript = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return count
`;

export const rateLimit = ({
    name,
    limit,
    windowSeconds,
    failClosed = false,
    byUser = false,
}: RateLimitOptions): RequestHandler => async (req, res, next) => {
    const identity = byUser ? req.userId : (req.ip || req.socket.remoteAddress || 'unknown');
    const key = `rate-limit:${name}:${identity}`;
    try {
        const count = Number(await criticalRedis.eval(incrementScript, 1, key, String(windowSeconds)));
        if (count > limit) {
            res.status(429).json({ message: 'Too many requests', code: 'RATE_LIMITED' });
            return;
        }
        next();
    } catch (error) {
        if (failClosed) {
            next(new AppError('Rate limiting is temporarily unavailable', 503));
            return;
        }
        console.error('Rate limiter unavailable; allowing request', {
            requestId: req.requestId,
            name,
            error,
        });
        next();
    }
};

export const globalApiRateLimit = rateLimit({
    name: 'global',
    limit: 300,
    windowSeconds: 60,
});
