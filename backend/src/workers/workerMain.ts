import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import { connectRedis } from '../config/redis.js';
import { expirePendingOrders, processPaidOrders, processRefundRetries } from '../controller/orderController.js';

const run = async (): Promise<void> => {
    await connectDatabase();
    await connectRedis();
    console.log('QueueSkip outbox worker started');
    let active = false;
    const timer = setInterval(() => {
        if (active) return;
        active = true;
        Promise.all([expirePendingOrders(), processPaidOrders(), processRefundRetries()])
            .then(([expired, processed, refunded]) => {
                if (expired || processed || refunded) console.log(`Worker completed: ${expired} expired, ${processed} orders confirmed, ${refunded} refunds processed`);
            })
            .catch((error: unknown) => console.error('Outbox worker iteration failed:', error))
            .finally(() => { active = false; });
    }, 2_000);
    const stop = (): void => {
        clearInterval(timer);
        void mongoose.disconnect();
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
};

run().catch((error: unknown) => {
    console.error('Worker startup failed:', error);
    process.exitCode = 1;
});
