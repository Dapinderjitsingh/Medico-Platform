import { Router } from 'express';
import * as aiController from './ai.controller.js';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { validate } from '../../middlewares/validate.js';
import { aiLimiter } from '../../middlewares/rateLimiter.js';
import { reportUpload } from '../../middlewares/upload.js';
import { symptomCheckSchema, analyzeReportSchema } from './ai.validation.js';

const router = Router();

router.use(authenticate);

router.get('/extracted-prescriptions', authorize('patient'), aiController.getExtractedPrescriptions);
router.get('/report-analyses', authorize('patient'), aiController.getReportAnalyses);
router.post('/symptom-check', aiLimiter, validate(symptomCheckSchema), aiController.symptomCheck);

// SSE streaming — prescription analysis with progress events
router.post('/analyze-prescription/:prescriptionId/stream', aiLimiter, aiController.analyzePrescriptionStream);

router.post(
  '/analyze-report',
  authorize('patient'),
  aiLimiter,
  reportUpload.single('report'),
  validate(analyzeReportSchema),
  aiController.analyzeReport
);

export default router;
