import { Router } from 'express';
import * as adminController from './admin.controller.js';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { validate } from '../../middlewares/validate.js';
import {
  createDoctorSchema,
  verifyDoctorSchema,
  doctorIdParamSchema,
  patientIdParamSchema,
  userIdParamSchema,
  adminCancelAppointmentSchema,
  removeReviewSchema,
} from './admin.validation.js';
import { rejectAppointmentSchema, appointmentIdSchema } from '../appointment/appointment.validation.js';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get('/dashboard', adminController.getDashboard);
router.get('/analytics', adminController.getAnalytics);

router.get('/doctors', adminController.getAllDoctors);
router.post('/doctors', validate(createDoctorSchema), adminController.createDoctor);
router.patch('/doctors/:id/verify', validate(verifyDoctorSchema), adminController.verifyDoctor);
router.patch('/doctors/:id/suspend', validate(doctorIdParamSchema), adminController.suspendDoctor);
router.patch('/doctors/:id/activate', validate(doctorIdParamSchema), adminController.activateUser);

router.get('/patients', adminController.getAllPatients);
router.patch('/patients/:id/suspend', validate(patientIdParamSchema), adminController.suspendPatient);
router.patch('/patients/:id/activate', validate(patientIdParamSchema), adminController.activateUser);

router.get('/appointments', adminController.getAllAppointments);
router.patch('/appointments/:id/cancel', validate(adminCancelAppointmentSchema), adminController.cancelAppointment);
router.patch('/appointments/:id/confirm', validate(appointmentIdSchema), adminController.confirmAppointment);
router.patch('/appointments/:id/reject', validate(rejectAppointmentSchema), adminController.rejectAppointment);
router.post('/appointments/:id/retry-email', validate(appointmentIdSchema), adminController.retryAppointmentEmails);

router.delete('/reviews/:reviewId', validate(removeReviewSchema), adminController.removeReview);
router.patch('/users/:id/activate', validate(userIdParamSchema), adminController.activateUser);

export default router;
