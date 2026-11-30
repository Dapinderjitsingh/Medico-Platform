import { Router } from 'express';
import * as appointmentController from './appointment.controller.js';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { validate } from '../../middlewares/validate.js';
import {
  cancelAppointmentSchema,
  rescheduleAppointmentSchema,
} from './appointment.validation.js';
import { addReview } from '../review/review.controller.js';
import { addReviewSchema } from '../review/review.validation.js';

const router = Router();

router.use(authenticate);

// NOTE: there is intentionally no public POST '/' route here. Appointments are
// only ever created server-side by payment.service.js's verifyAndBook, after the
// Razorpay signature has been verified. A public booking route with no payment
// check was previously exposed here and let anyone book a paid slot for free —
// removed rather than gated, since the frontend never called it (see BookAppointment.jsx,
// which only calls /payments/create-order + /payments/verify).
router.get('/:id', appointmentController.getAppointment);
router.patch('/:id/cancel', validate(cancelAppointmentSchema), appointmentController.cancelAppointment);
router.patch('/:id/reschedule', authorize('patient'), validate(rescheduleAppointmentSchema), appointmentController.rescheduleAppointment);
router.post('/:id/review', authorize('patient'), validate(addReviewSchema), addReview);

export default router;
