
import asyncHandler from '../../utils/asyncHandler.js';
import ApiResponse from '../../utils/ApiResponse.js';
import ApiError from '../../utils/ApiError.js';
import * as patientService from './patient.service.js';
import { getPatientPrescriptions } from '../prescription/prescription.service.js';

// Upload medical report
export const uploadReport = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'No file uploaded');
  }

  const allowedTypes = [
    'image/jpeg',
    'image/png',
    'image/jpg',
    'application/pdf',
  ];

  if (!allowedTypes.includes(req.file.mimetype)) {
    throw new ApiError(400, 'Only JPG, PNG and PDF files are allowed');
  }

  const report = await patientService.uploadReport(
    req.user._id,
    req.validated.body,
    req.file.buffer,
    req.file.mimetype
  );

  res.status(201).json(
    new ApiResponse(201, report, 'Report uploaded')
  );
});

// Get patient appointments
export const getMyAppointments = asyncHandler(async (req, res) => {
  const result = await patientService.getMyAppointments(
    req.user._id,
    req.query
  );

  res.status(200).json(
    new ApiResponse(200, result, 'Appointments fetched successfully')
  );
});

// Get patient prescriptions
export const getMyPrescriptions = asyncHandler(async (req, res) => {
  const prescriptions = await getPatientPrescriptions(
    req.user._id,
    req.query
  );

  res.status(200).json(
    new ApiResponse(200, prescriptions, 'Prescriptions fetched successfully')
  );
});

// Get all patient medical reports
export const getMyReports = asyncHandler(async (req, res) => {
  const result = await patientService.getMyReports(
    req.user._id,
    req.query
  );

  res.status(200).json(
    new ApiResponse(200, result, 'Medical reports fetched successfully')
  );
});

// Get a single medical report
export const getReport = asyncHandler(async (req, res) => {
  const report = await patientService.getReport(
    req.user._id,
    req.params.id
  );

  res.status(200).json(
    new ApiResponse(200, report, 'Medical report fetched successfully')
  );
});

// Delete medical report
export const deleteReport = asyncHandler(async (req, res) => {
  await patientService.deleteReport(
    req.user._id,
    req.params.id
  );

  res.status(200).json(
    new ApiResponse(200, null, 'Medical report deleted successfully')
  );
});
