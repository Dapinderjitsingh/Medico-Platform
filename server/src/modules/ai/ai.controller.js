import asyncHandler from '../../utils/asyncHandler.js';
import ApiResponse from '../../utils/ApiResponse.js';
import ApiError from '../../utils/ApiError.js';
import * as aiService from './ai.service.js';

export const symptomCheck = asyncHandler(async (req, res) => {
  const result = await aiService.checkSymptoms(req.validated.body);
  res.status(200).json(new ApiResponse(200, result, 'Symptom analysis complete'));
});

// SSE streaming endpoint — sends progress events then the full result.
// Deliberately NOT wrapped in asyncHandler: once res.flushHeaders() below has
// sent the SSE headers, the response is committed — Express's error middleware
// can no longer send a JSON error response, so failures must be caught here and
// written into the event stream itself (see the `send({ status: 'error', ... })`
// call below) instead of being forwarded via next().
export const analyzePrescriptionStream = async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // disable nginx buffering
  res.flushHeaders();

  const send = (data) => {
    if (!res.writableEnded) res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const analysis = await aiService.analyzePrescriptionStream(
      req.params.prescriptionId,
      req.user._id,
      send,
    );
    send({ status: 'done', analysis });
  } catch (err) {
    send({ status: 'error', message: err.message || 'Analysis failed' });
  }

  res.end();
};

export const analyzeReport = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, 'Please upload a medical report');
  const result = await aiService.analyzeReport({
    file: req.file,
    reportType: req.validated.body.reportType,
    patientId: req.user._id,
  });
  res.status(200).json(new ApiResponse(200, result, 'Report analyzed'));
});

export const getExtractedPrescriptions = asyncHandler(async (req, res) => {
  const prescriptions = await aiService.getExtractedPrescriptions(req.user._id);
  res.status(200).json(new ApiResponse(200, prescriptions, 'Extracted prescriptions fetched'));
});

export const getReportAnalyses = asyncHandler(async (req, res) => {
  const analyses = await aiService.getReportAnalyses(req.user._id);
  res.status(200).json(new ApiResponse(200, analyses, 'Report analyses fetched'));
});
