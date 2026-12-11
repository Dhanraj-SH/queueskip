import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { cacheRedis, criticalRedis } from './config/redis.js';
import requestId from './middleware/requestId.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import movieRoutes from './routes/movieRoutes.js';
import meRoutes from './routes/meRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import personRoutes from './routes/personRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import watchlistRoutes from './routes/watchlistRoutes.js';
import showRoutes from './routes/showRoutes.js';
import holdRoutes from './routes/holdRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import offerRoutes from './routes/offerRoutes.js';
import { globalApiRateLimit } from './middleware/rateLimit.js';
import webhookRoutes from './routes/webhookRoutes.js';

const app = express();

app.use(requestId);
app.use(helmet());
app.use(
    cors({
        origin: env.COOKIE_ORIGINS.split(',').map((origin) => origin.trim()),
        credentials: true,
    }),
);
app.use('/api', globalApiRateLimit);
app.use('/api/webhooks', express.raw({ type: 'application/json', limit: '100kb' }), webhookRoutes);
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.get('/healthz', (_req, res) => {
    res.status(200).json({ data: { status: 'ok' } });
});

app.get('/readyz', (_req, res) => {
    const mongoReady = mongoose.connection.readyState === 1;
    const cacheRedisReady = cacheRedis.status === 'ready';
    const criticalRedisReady = criticalRedis.status === 'ready';

    const check = mongoReady && cacheRedisReady && criticalRedisReady;

    res.status(check ? 200 : 503).json({
        data: {
            status: check ? 'ok' : 'error',
            dependencies: {
                mongodb: mongoReady ? 'up' : 'down',
                cacheRedis: cacheRedisReady ? 'up' : 'down',
                criticalRedis: criticalRedisReady ? 'up' : 'down',
            },
        },
    });
});

app.use('/api/auth', authRoutes);
app.use('/api/movies', movieRoutes);
app.use('/api/me', meRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/people', personRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/watchlist', watchlistRoutes);
app.use('/api/shows', showRoutes);
app.use('/api/holds', holdRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/offers', offerRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
