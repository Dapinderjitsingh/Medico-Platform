import { Router } from 'express';
import * as paymentController from './payment.controller.js';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { validate } from '../../middlewares/validate.js';
import { createOrderSchema, verifyPaymentSchema, releaseHoldSchema } from './payment.validation.js';

const router = Router();

router.use(authenticate, authorize('patient'));

router.post('/create-order', validate(createOrderSchema), paymentController.createOrder);
router.post('/verify', validate(verifyPaymentSchema), paymentController.verifyPayment);
router.post('/release-hold', validate(releaseHoldSchema), paymentController.releaseHold);

export default router;
