import mongoose from 'mongoose';
import Appointment from './appointment.model.js';
import PaymentAttempt from '../payment/paymentAttempt.model.js';
import Slot from '../doctor/slot.model.js';
import DoctorProfile from '../doctor/doctorProfile.model.js';
import ApiError from '../../utils/ApiError.js';
import { sendEmail } from '../../utils/sendEmail.js';
import {
  appointmentBookedTemplate,
  appointmentCancelledTemplate,
  appointmentDecisionTemplate,
  doctorAppointmentReviewTemplate,
} from '../../utils/emailTemplates.js';
import { createNotification, createNotificationOnce } from '../notification/notification.service.js';
import { emitSlotBooked, emitSlotReleased } from '../../socket/index.js';
import { buildDecisionUpdates, validateAppointmentDecision } from './appointmentDecision.js';
import { trySendEmail } from '../../utils/trySendEmail.js';
import { sendAppointmentEmailOnce } from './appointmentEmail.js';
import { bookingFields } from './bookingFields.js';
import { cancelAppointmentInTransaction } from './appointmentCancellation.js';

// Called only internally by payment.service.js's verifyAndBook, after the Razorpay
// signature has been verified — there is no public HTTP route that calls this
// directly. paymentData is always populated by that caller; the `= null` default
// exists solely so the slotFilter branch below is well-defined, not to support an
// unpaid booking path.
export const bookAppointment = async (patientId, { slotId, doctorId, type, notes }, paymentData = null) => {
  const doctorProfile = await DoctorProfile.findOne({ userId: doctorId });

if (!doctorProfile) {
  throw new ApiError(404, 'Doctor not found');
}

if (!doctorProfile.isAcceptingPatients) {
  throw new ApiError(400, 'Doctor is not accepting patients');
}
  if (!doctorProfile.appointmentType.includes(type)) {
    throw new ApiError(400, `Doctor does not offer ${type} appointments`);
  }

  const session = await mongoose.startSession();
  let appointment;

  try {
    await session.withTransaction(async () => {
      // A paid booking must already hold the slot under this patient (acquired at
      // payment-order time); a free/direct booking flips it straight from available.
      const slotFilter = paymentData
        ? { _id: slotId, doctorId, status: 'held', heldBy: patientId }
        : { _id: slotId, doctorId, status: 'available' };

      const slot = await Slot.findOneAndUpdate(
        slotFilter,
        { $set: { status: 'booked' }, $unset: { heldBy: '', holdExpiresAt: '' } },
        { session, new: true }
      );
      if (!slot) {
        throw new ApiError(
          409,
          paymentData ? 'Your slot hold expired before payment completed. Please try again.' : 'Slot is no longer available'
        );
      }

      [appointment] = await Appointment.create(
        [
          {
            patientId,
            doctorId,
            slotId,
            type,
            notes,
            ...bookingFields(paymentData),
            consultationFee: doctorProfile.consultationFee,
            ...(type === 'video' && { videoRoomId: new mongoose.Types.ObjectId().toString() }),
            ...(paymentData && {
              payment: { orderId: paymentData.orderId, paymentId: paymentData.paymentId, status: 'paid' },
            }),
          },
        ],
        { session }
      );

      if (paymentData) {
        const attempt = await PaymentAttempt.findOneAndUpdate(
          {
            _id: paymentData.attemptId,
            orderId: paymentData.orderId,
            patientId,
            doctorId,
            slotId,
            status: 'created',
          },
          {
            $set: {
              status: 'paid',
              paymentId: paymentData.paymentId,
              appointmentId: appointment._id,
            },
          },
          { session, new: true }
        );
        if (!attempt) throw new ApiError(409, 'Payment order has already been used');
      }

      await Slot.findByIdAndUpdate(slotId, { appointmentId: appointment._id }, { session });
    });
  } finally {
    await session.endSession();
  }

  const slot = await Slot.findById(slotId);
  emitSlotBooked(doctorId.toString(), slot.date.toISOString().split('T')[0], slotId.toString());

  return appointment;
};

export const notifyVerifiedBooking = async (appointmentId) => {
  const appointment = await Appointment.findOne({
    _id: appointmentId,
    status: 'confirmed',
    'payment.status': 'paid',
  })
    .populate('patientId', 'name email')
    .populate('doctorId', 'name email')
    .populate('slotId', 'date startTime endTime');
  if (!appointment) return;

  const { patientId, doctorId, slotId } = appointment;
  const date = slotId.date.toDateString();
  const time = slotId.startTime;
  const consultationType = appointment.type === 'video' ? 'Video consultation' : 'In-person visit';
  const fee = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
    .format(appointment.consultationFee);
  const dashboardUrl = '/doctor/appointments?status=confirmed';

  await Promise.allSettled([
    createNotificationOnce({
      userId: doctorId._id,
      type: 'appointment_booked',
      title: 'New Confirmed Appointment',
      message: `${patientId.name} booked a ${consultationType.toLowerCase()} on ${date} at ${time}. Fee: ${fee}.`,
      meta: { appointmentId: appointment._id, href: dashboardUrl },
      dedupeKey: `appointment:${appointment._id}:doctor-booked`,
    }),
    createNotificationOnce({
      userId: patientId._id,
      type: 'appointment_confirmed',
      title: 'Appointment Confirmed',
      message: `Your ${consultationType.toLowerCase()} with Dr. ${doctorId.name} on ${date} at ${time} is confirmed.`,
      meta: { appointmentId: appointment._id, href: `/dashboard/appointments/${appointment._id}` },
      dedupeKey: `appointment:${appointment._id}:patient-confirmed`,
    }),
    (async () => {
      const template = doctorAppointmentReviewTemplate({
        appointmentId: appointment._id.toString(),
        patientName: patientId.name,
        date,
        time,
        type: consultationType,
        fee,
      });
      await sendAppointmentEmailOnce(
        Appointment,
        appointment._id,
        'doctorEmailStatus',
        () => sendEmail({ to: doctorId.email, ...template }),
        `Doctor confirmation email for ${appointment._id}`
      );
    })(),
    (async () => {
      const template = appointmentBookedTemplate(patientId.name, doctorId.name, date, time, consultationType);
      await sendAppointmentEmailOnce(
        Appointment,
        appointment._id,
        'patientDecisionEmailStatus',
        () => sendEmail({ to: patientId.email, ...template }),
        `Patient confirmation email for ${appointment._id}`
      );
    })(),
  ]);
};

const populatedAppointment = (appointmentId) => Appointment.findById(appointmentId)
  .populate('patientId', 'name email')
  .populate('doctorId', 'name email')
  .populate('slotId', 'date startTime endTime');

const notifyDecision = async (appointment) => {
  const { patientId, doctorId, slotId } = appointment;
  const decision = appointment.status;
  const refundRequired = decision === 'rejected' && appointment.payment?.status === 'paid';
  const template = appointmentDecisionTemplate({
    patientName: patientId.name,
    doctorName: doctorId.name,
    date: slotId.date.toDateString(),
    time: slotId.startTime,
    decision,
    reason: appointment.cancellationReason,
    refundRequired,
  });
  const sent = await trySendEmail(
    () => sendEmail({ to: patientId.email, ...template }),
    `Patient decision email for ${appointment._id}`
  );
  await Appointment.updateOne(
    { _id: appointment._id },
    { $set: { patientDecisionEmailStatus: sent ? 'sent' : 'failed' } }
  );
};

export const reviewAppointment = async (actorId, role, appointmentId, decision, reason) => {
  const existing = await Appointment.findById(appointmentId);
  if (!existing) throw new ApiError(404, 'Appointment not found');

  const paymentAttempt = await PaymentAttempt.findOne({
    appointmentId: existing._id,
    orderId: existing.payment?.orderId,
    paymentId: existing.payment?.paymentId,
    patientId: existing.patientId,
    doctorId: existing.doctorId,
    slotId: existing.slotId,
    status: 'paid',
  });
  if (existing.payment?.status !== 'paid' || !paymentAttempt) {
    throw new ApiError(409, 'Appointment payment association is not verified');
  }

  const validation = validateAppointmentDecision({ appointment: existing, actorId, role, decision });
  if (validation.idempotent) return existing;

  const session = await mongoose.startSession();
  let appointment;
  let releasedSlot;
  let didTransition = false;
  try {
    await session.withTransaction(async () => {
      appointment = await Appointment.findOneAndUpdate(
        { _id: appointmentId, doctorId: existing.doctorId, status: 'pending' },
        { $set: buildDecisionUpdates(existing, decision, reason) },
        { new: true, session }
      );

      if (!appointment) {
        const latest = await Appointment.findById(appointmentId).session(session);
        const latestValidation = validateAppointmentDecision({ appointment: latest, actorId, role, decision });
        if (latestValidation.idempotent) {
          appointment = latest;
          return;
        }
        throw new ApiError(409, 'Appointment was reviewed by another request');
      }
      didTransition = true;

      if (decision === 'rejected') {
        releasedSlot = await Slot.findOneAndUpdate(
          { _id: appointment.slotId, appointmentId: appointment._id, status: 'booked' },
          { $set: { status: 'available', appointmentId: null } },
          { new: true, session }
        );
      }
    });
  } finally {
    await session.endSession();
  }

  if (!didTransition) return appointment;

  if (releasedSlot) {
    emitSlotReleased(actorId.toString(), releasedSlot.date.toISOString().split('T')[0], releasedSlot._id.toString());
  }

  const details = await populatedAppointment(appointment._id);
  await Promise.allSettled([
    createNotification({
      userId: details.patientId._id,
      type: decision === 'confirmed' ? 'appointment_confirmed' : 'appointment_rejected',
      title: decision === 'confirmed' ? 'Appointment Confirmed' : 'Appointment Rejected',
      message: decision === 'confirmed'
        ? 'Your doctor confirmed the appointment.'
        : `Your doctor rejected the appointment.${details.payment?.status === 'paid' ? ' A refund is required and is awaiting processing.' : ''}`,
      meta: { appointmentId: details._id },
    }),
    notifyDecision(details),
  ]);
  return details;
};

export const retryAppointmentEmails = async (actorId, role, appointmentId) => {
  const appointment = await populatedAppointment(appointmentId);
  if (!appointment) throw new ApiError(404, 'Appointment not found');
  if (role !== 'admin' && (role !== 'doctor' || appointment.doctorId._id.toString() !== actorId.toString())) {
    throw new ApiError(403, 'You are not authorised to retry these emails');
  }
  if (appointment.payment?.status !== 'paid') {
    throw new ApiError(400, 'Email retry is available only for verified paid appointments');
  }

  const results = {};
  if (['pending', 'failed'].includes(appointment.doctorEmailStatus)) {
    const template = doctorAppointmentReviewTemplate({
      appointmentId: appointment._id.toString(),
      patientName: appointment.patientId.name,
      date: appointment.slotId.date.toDateString(),
      time: appointment.slotId.startTime,
      type: appointment.type === 'video' ? 'Video consultation' : 'In-person visit',
      fee: new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(appointment.consultationFee),
    });
    results.doctor = await sendAppointmentEmailOnce(
      Appointment,
      appointment._id,
      'doctorEmailStatus',
      () => sendEmail({ to: appointment.doctorId.email, ...template }),
      `Doctor appointment email for ${appointment._id}`
    );
  }

  if (['confirmed', 'rejected'].includes(appointment.status) && ['pending', 'failed'].includes(appointment.patientDecisionEmailStatus)) {
    const template = appointment.status === 'confirmed'
      ? appointmentBookedTemplate(
          appointment.patientId.name,
          appointment.doctorId.name,
          appointment.slotId.date.toDateString(),
          appointment.slotId.startTime,
          appointment.type === 'video' ? 'Video consultation' : 'In-person visit'
        )
      : appointmentDecisionTemplate({
          patientName: appointment.patientId.name,
          doctorName: appointment.doctorId.name,
          date: appointment.slotId.date.toDateString(),
          time: appointment.slotId.startTime,
          decision: appointment.status,
          reason: appointment.cancellationReason,
          refundRequired: appointment.payment?.status === 'paid' && appointment.status === 'rejected',
        });
    results.patient = await sendAppointmentEmailOnce(
      Appointment,
      appointment._id,
      'patientDecisionEmailStatus',
      () => sendEmail({ to: appointment.patientId.email, ...template }),
      `Patient decision email for ${appointment._id}`
    );
  }
  return results;
};

export const getAppointment = async (userId, appointmentId) => {
  const appointment = await Appointment.findById(appointmentId)
    .populate('patientId', 'name email avatar')
    .populate('doctorId', 'name email avatar')
    .populate('slotId', 'date startTime endTime');

  if (!appointment) throw new ApiError(404, 'Appointment not found');

  const isOwner =
    appointment.patientId._id.toString() === userId.toString() ||
    appointment.doctorId._id.toString() === userId.toString();
  if (!isOwner) throw new ApiError(403, 'Access denied');

  return appointment;
};

export const cancelAppointment = async (userId, appointmentId, reason, userRole) => {
  const appointment = await Appointment.findById(appointmentId)
    .populate('patientId', 'name email')
    .populate('doctorId', 'name email')
    .populate('slotId', 'date startTime endTime');

  if (!appointment) throw new ApiError(404, 'Appointment not found');

  const isPatient = appointment.patientId._id.toString() === userId.toString();
  const isAdmin = userRole === 'admin';

  if (!isPatient && !isAdmin) throw new ApiError(403, 'Not authorised to cancel this appointment');

  if (!['pending', 'confirmed'].includes(appointment.status)) {
    throw new ApiError(400, 'This appointment cannot be cancelled');
  }

  const session = await mongoose.startSession();
  let releasedSlot;
  try {
    await session.withTransaction(async () => {
      ({ slot: releasedSlot } = await cancelAppointmentInTransaction({
        Appointment,
        Slot,
        session,
        appointmentId,
        patientId: userRole === 'admin' ? undefined : userId,
        reason,
      }));
    });
  } finally {
    await session.endSession();
  }

  const { patientId, doctorId, slotId } = appointment;
  const isoDate = releasedSlot.date.toISOString().split('T')[0];
  emitSlotReleased(doctorId._id.toString(), isoDate, releasedSlot._id.toString());

  const dateStr = slotId.date.toDateString();
  const cancelledBy = isAdmin ? 'Admin' : 'the patient';

  sendEmail({
    to: patientId.email,
    ...appointmentCancelledTemplate(patientId.name, patientId.name, doctorId.name, dateStr, slotId.startTime, cancelledBy),
  }).catch((err) => console.error('[Email] Cancel email failed:', err.message)); // eslint-disable-line no-console
  sendEmail({
    to: doctorId.email,
    ...appointmentCancelledTemplate(doctorId.name, patientId.name, doctorId.name, dateStr, slotId.startTime, cancelledBy),
  }).catch((err) => console.error('[Email] Cancel email failed:', err.message)); // eslint-disable-line no-console

  await createNotification({
    userId: patientId._id,
    type: 'appointment_cancelled',
    title: 'Appointment Cancelled',
    message: `Your appointment on ${dateStr} at ${slotId.startTime} has been cancelled.`,
    meta: { appointmentId },
  });

  return populatedAppointment(appointmentId);
};

export const rescheduleAppointment = async (patientId, appointmentId, newSlotId) => {
  const oldAppointment = await Appointment.findOne({ _id: appointmentId, patientId })
    .populate('slotId', 'date startTime endTime doctorId')
    .populate('doctorId', 'name');

  if (!oldAppointment) throw new ApiError(404, 'Appointment not found');
  if (!['pending', 'confirmed'].includes(oldAppointment.status)) {
    throw new ApiError(400, 'This appointment cannot be rescheduled');
  }

  const session = await mongoose.startSession();
  let newAppointment;
  let newSlot;

  try {
    await session.withTransaction(async () => {
      // Book the new slot atomically
      newSlot = await Slot.findOneAndUpdate(
        { _id: newSlotId, doctorId: oldAppointment.doctorId._id, status: 'available' },
        { $set: { status: 'booked' } },
        { session, new: true }
      );
      if (!newSlot) throw new ApiError(409, 'New slot is not available');

      // Cancel old appointment + release old slot
      oldAppointment.status = 'rescheduled';
      oldAppointment.cancelledAt = new Date();
      await oldAppointment.save({ session });
      await Slot.findByIdAndUpdate(oldAppointment.slotId._id, { status: 'available', appointmentId: null }, { session });

      [newAppointment] = await Appointment.create(
        [
          {
            patientId,
            doctorId: oldAppointment.doctorId._id,
            slotId: newSlotId,
            type: oldAppointment.type,
            notes: oldAppointment.notes,
            status: 'pending',
            consultationFee: oldAppointment.consultationFee,
            rescheduledFrom: oldAppointment._id,
          },
        ],
        { session }
      );

      await Slot.findByIdAndUpdate(newSlotId, { appointmentId: newAppointment._id }, { session });
    });
  } finally {
    await session.endSession();
  }

  const doctorId = oldAppointment.doctorId._id.toString();
  const oldIsoDate = oldAppointment.slotId.date.toISOString().split('T')[0];
  emitSlotReleased(doctorId, oldIsoDate, oldAppointment.slotId._id.toString());
  const newIsoDate = newSlot.date.toISOString().split('T')[0];
  emitSlotBooked(doctorId, newIsoDate, newSlotId.toString());

  return newAppointment;
};
