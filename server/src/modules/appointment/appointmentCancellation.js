import ApiError from '../../utils/ApiError.js';

export const cancelAppointmentInTransaction = async ({
  Appointment,
  Slot,
  session,
  appointmentId,
  patientId,
  reason,
  cancelledAt = new Date(),
}) => {
  const appointmentFilter = {
    _id: appointmentId,
    status: { $in: ['pending', 'confirmed'] },
    ...(patientId && { patientId }),
  };
  const appointment = await Appointment.findOneAndUpdate(
    appointmentFilter,
    {
      $set: {
        status: 'cancelled',
        cancellationReason: reason,
        cancelledAt,
      },
    },
    { new: true, session }
  );
  if (!appointment) throw new ApiError(409, 'Appointment is no longer cancellable');

  const slot = await Slot.findOneAndUpdate(
    { _id: appointment.slotId, appointmentId: appointment._id, status: 'booked' },
    { $set: { status: 'available', appointmentId: null } },
    { new: true, session }
  );
  if (!slot) throw new ApiError(409, 'Appointment slot is no longer booked');

  return { appointment, slot };
};
