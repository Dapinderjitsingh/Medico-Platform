import Razorpay from 'razorpay';
import { env } from '../../config/env.js';
import ApiError from '../../utils/ApiError.js';
import DoctorProfile from '../doctor/doctorProfile.model.js';
import Slot from '../doctor/slot.model.js';
import Appointment from '../appointment/appointment.model.js';
import PaymentAttempt from './paymentAttempt.model.js';
import { bookAppointment, notifyVerifiedBooking } from '../appointment/appointment.service.js';
import { emitSlotHeld, emitSlotReleased } from '../../socket/index.js';
import { isCapturedPaymentForAttempt, verifyRazorpaySignature } from './paymentVerification.js';
import { releasePatientSlotHold, reserveSlotHold } from './slotReservation.js';
import { runIdempotentBooking } from './idempotentBooking.js';

const razorpay = new Razorpay({
  key_id: env.RAZORPAY_KEY_ID,
  key_secret: env.RAZORPAY_KEY_SECRET,
});

const isoDateOf = (slot) => slot.date.toISOString().split('T')[0];

const notifyBookingSafely = async (appointmentId) => {
  try {
    await notifyVerifiedBooking(appointmentId);
  } catch {
    process.stderr.write(`[Booking] Notification processing failed for ${appointmentId}\n`);
  }
};

export const createOrder = async ({ slotId, doctorId, type, patientId }) => {
  const doctorProfile = await DoctorProfile.findOne({ userId: doctorId });
  if (!doctorProfile) throw new ApiError(404, 'Doctor not found');
  if (!doctorProfile.isVerified) throw new ApiError(400, 'Doctor is not verified');
  if (!doctorProfile.isAcceptingPatients) throw new ApiError(400, 'Doctor is not accepting patients');
  if (!doctorProfile.appointmentType.includes(type)) {
    throw new ApiError(400, `Doctor does not offer ${type} appointments`);
  }

  const now = new Date();
  const holdExpiresAt = new Date(now.getTime() + env.SLOT_HOLD_MINUTES * 60 * 1000);

  // Atomic compare-and-swap: grabs a free slot, lets the same patient refresh
  // their own hold (e.g. re-clicking Pay after dismissing Razorpay), or takes
  // over a hold that's expired but hasn't been swept back to 'available' yet.
  const slot = await reserveSlotHold(Slot, { slotId, doctorId, patientId, now, holdExpiresAt });
  if (!slot) throw new ApiError(409, 'Slot is no longer available');

  emitSlotHeld(doctorId.toString(), isoDateOf(slot), slotId.toString(), holdExpiresAt);

  const amountInPaise = Math.round(doctorProfile.consultationFee * 100);

  // Razorpay receipt max = 40 chars. Use last 8 of slotId + base36 timestamp = ~20 chars.
  const receipt = `mb_${slotId.toString().slice(-8)}_${Date.now().toString(36)}`;

  let order;
  try {
    order = await razorpay.orders.create({
      amount: amountInPaise,
      currency: 'INR',
      receipt,
      notes: { doctorId: doctorId.toString(), slotId: slotId.toString(), type },
    });
  } catch (err) {
    // Order creation failed — don't leave the slot held with no way to pay for it.
    await releaseHold({ slotId, patientId });
    const msg = err?.error?.description || err?.message || 'Razorpay order creation failed';
    throw new ApiError(502, msg);
  }

  try {
    await PaymentAttempt.create({
      orderId: order.id,
      patientId,
      doctorId,
      slotId,
      type,
      amount: order.amount,
      currency: order.currency,
    });
  } catch {
    await releaseHold({ slotId, patientId });
    throw new ApiError(500, 'Unable to save payment order');
  }

  return {
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    key: env.RAZORPAY_KEY_ID,
    holdExpiresAt,
  };
};

export const releaseHold = async ({ slotId, patientId }) => {
  const slot = await releasePatientSlotHold(Slot, slotId, patientId);
  if (slot) emitSlotReleased(slot.doctorId.toString(), isoDateOf(slot), slot._id.toString());
  return slot;
};

export const verifyAndBook = async (patientId, {
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  slotId,
  doctorId,
  type,
  notes,
}) => {
  const attempt = await PaymentAttempt.findOne({
    orderId: razorpayOrderId,
    patientId,
    slotId,
    doctorId,
    type,
  });
  if (!attempt) throw new ApiError(400, 'Payment order does not match this booking');
  verifyRazorpaySignature({
    orderId: attempt.orderId,
    paymentId: razorpayPaymentId,
    signature: razorpaySignature,
    secret: env.RAZORPAY_KEY_SECRET,
  });

  let razorpayPayment;
  try {
    razorpayPayment = await razorpay.payments.fetch(razorpayPaymentId);
  } catch {
    throw new ApiError(502, 'Unable to verify payment with Razorpay');
  }

  if (!isCapturedPaymentForAttempt(razorpayPayment, attempt)) {
    throw new ApiError(400, 'Payment is not captured for this booking');
  }

  const appointment = await runIdempotentBooking({
    attempt,
    paymentId: razorpayPaymentId,
    create: () => bookAppointment(
      patientId,
      { slotId, doctorId, type, notes },
      { orderId: attempt.orderId, paymentId: razorpayPaymentId, attemptId: attempt._id }
    ),
    reloadAttempt: (attemptId) => PaymentAttempt.findById(attemptId),
    findAppointment: (paidAttempt) => Appointment.findOne({
        _id: paidAttempt.appointmentId,
        patientId,
        slotId,
        'payment.orderId': paidAttempt.orderId,
        'payment.paymentId': razorpayPaymentId,
        'payment.status': 'paid',
      }),
  });
  await notifyBookingSafely(appointment._id);
  return appointment;
};
