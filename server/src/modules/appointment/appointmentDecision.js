import ApiError from '../../utils/ApiError.js';

export const validateAppointmentDecision = ({ appointment, actorId, role, decision }) => {
  if (role !== 'admin' && (role !== 'doctor' || appointment.doctorId.toString() !== actorId.toString())) {
    throw new ApiError(403, 'You are not authorised to review this appointment');
  }

  if (appointment.payment?.status !== 'paid') {
    throw new ApiError(409, 'Only paid appointments can be reviewed');
  }

  if (appointment.status === decision) return { idempotent: true };
  if (appointment.status !== 'pending') {
    throw new ApiError(409, 'Only pending appointments can be reviewed');
  }

  return { idempotent: false };
};

export const buildDecisionUpdates = (appointment, decision, reason, decidedAt = new Date()) => {
  if (decision === 'confirmed') {
    return {
      status: decision,
      confirmedAt: decidedAt,
      patientDecisionEmailStatus: 'pending',
    };
  }

  return {
    status: decision,
    rejectedAt: decidedAt,
    cancellationReason: reason,
    patientDecisionEmailStatus: 'pending',
    ...(appointment.payment?.status === 'paid' && { 'payment.refundStatus': 'refund_required' }),
  };
};