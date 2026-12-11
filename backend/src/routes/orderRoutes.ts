import { Router } from 'express';
import {
    cancelMyOrder,
    createOrder,
    getMyOrder,
    listMyOrders,
    listOrderTickets,
    payOrder,
} from '../controller/orderController';
import { applyCoupon, removeCoupon } from '../controller/promoController';
import { rateLimit } from '../middleware/rateLimit';
import { authenticate, requireVerified } from '../middleware/authMiddleware';

const router = Router();

router.get('/', authenticate, listMyOrders);
router.post('/', authenticate, requireVerified, rateLimit({ name: 'order-create', limit: 10, windowSeconds: 60, byUser: true }), createOrder);
router.post('/:id/coupon', authenticate, rateLimit({ name: 'coupon-apply', limit: 10, windowSeconds: 60, byUser: true, failClosed: true }), applyCoupon);
router.delete('/:id/coupon', authenticate, removeCoupon);
router.get('/:id', authenticate, getMyOrder);
router.post('/:id/cancel', authenticate, cancelMyOrder);
router.post('/:id/pay', authenticate, payOrder);
router.get('/:id/tickets', authenticate, listOrderTickets);

export default router;
