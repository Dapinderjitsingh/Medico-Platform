import { trySendEmail } from '../../utils/trySendEmail.js';

export const sendAppointmentEmailOnce = async (Appointment, appointmentId, statusField, send, context) => {
  const claimed = await Appointment.findOneAndUpdate(
    { _id: appointmentId, [statusField]: { $in: ['pending', 'failed'] } },
    { $set: { [statusField]: 'sending' } },
    { new: true }
  );
  if (!claimed) return null;

  const sent = await trySendEmail(send, context);
  await Appointment.updateOne(
    { _id: appointmentId },
    { $set: { [statusField]: sent ? 'sent' : 'failed' } }
  );
  return sent;
};