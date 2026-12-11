import { Router } from 'express';
import { listActiveOffers } from '../controller/promoController';

const router = Router();

router.get('/', listActiveOffers);

export default router;
