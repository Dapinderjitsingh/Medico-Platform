import ApiError from '../../utils/ApiError.js';

export const runIdempotentBooking = async ({ attempt, paymentId, create, reloadAttempt, findAppointment }) => {
  if (attempt.status === 'paid') {
    if (attempt.paymentId !== paymentId || !attempt.appointmentId) {
      throw new ApiError(409, 'Payment order has already been used');
    }
    const appointment = await findAppointment(attempt);
    if (!appointment) throw new ApiError(409, 'Confirmed appointment could not be found');
    return appointment;
  }

  try {
    return await create();
  } catch (error) {
    const completedAttempt = await reloadAttempt(attempt._id);
    if (completedAttempt?.status === 'paid' && completedAttempt.paymentId === paymentId) {
      const appointment = await findAppointment(completedAttempt);
      if (appointment) return appointment;
    }
    throw error;
  }
};