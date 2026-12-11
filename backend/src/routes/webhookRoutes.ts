import { Router } from 'express';
import { handlePaymentWebhook } from '../controller/webhookController';

const router = Router();

router.post('/payments', handlePaymentWebhook);

export default router;
