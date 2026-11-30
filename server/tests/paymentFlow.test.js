import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import ApiError from '../src/utils/ApiError.js';
import { bookingFields } from '../src/modules/appointment/bookingFields.js';
import { sendAppointmentEmailOnce } from '../src/modules/appointment/appointmentEmail.js';
import { isCapturedPaymentForAttempt, verifyRazorpaySignature } from '../src/modules/payment/paymentVerification.js';
import { runIdempotentBooking } from '../src/modules/payment/idempotentBooking.js';
import { releaseExpiredSlotHold, releasePatientSlotHold, reserveSlotHold } from '../src/modules/payment/slotReservation.js';
import { createNotificationRecord } from '../src/modules/notification/notificationRecord.js';

const secret = 'test-secret';
const attempt = { orderId: 'order_test', amount: 150000, currency: 'INR' };

test('confirmed appointment fields are produced only for the verified-payment path', () => {
  const decidedAt = new Date('2026-10-27T00:00:00Z');
  assert.deepEqual(bookingFields(null, decidedAt), { status: 'pending' });
  assert.deepEqual(bookingFields({ paymentId: 'pay_test' }, decidedAt), {
    status: 'confirmed',
    confirmedAt: decidedAt,
    doctorEmailStatus: 'pending',
    patientDecisionEmailStatus: 'pending',
  });
});

test('valid Razorpay signature and matching captured payment are accepted', () => {
  const paymentId = 'pay_test';
  const signature = crypto.createHmac('sha256', secret).update(`${attempt.orderId}|${paymentId}`).digest('hex');
  assert.doesNotThrow(() => verifyRazorpaySignature({ orderId: attempt.orderId, paymentId, signature, secret }));
  assert.equal(isCapturedPaymentForAttempt({
    order_id: attempt.orderId,
    status: 'captured',
    amount: attempt.amount,
    currency: attempt.currency,
  }, attempt), true);
});

test('invalid signature and failed or mismatched payments cannot pass verification', () => {
  assert.throws(
    () => verifyRazorpaySignature({ orderId: attempt.orderId, paymentId: 'pay_bad', signature: '0'.repeat(64), secret }),
    (error) => error instanceof ApiError && error.statusCode === 400
  );
  assert.equal(isCapturedPaymentForAttempt({ order_id: attempt.orderId, status: 'failed', amount: attempt.amount, currency: 'INR' }, attempt), false);
  assert.equal(isCapturedPaymentForAttempt({ order_id: 'order_other', status: 'captured', amount: attempt.amount, currency: 'INR' }, attempt), false);
});

test('duplicate payment callbacks return the existing appointment without creating another', async () => {
  const appointment = { _id: 'appointment-1' };
  let createCalls = 0;
  const result = await runIdempotentBooking({
    attempt: { ...attempt, status: 'paid', paymentId: 'pay_test', appointmentId: appointment._id },
    paymentId: 'pay_test',
    create: async () => { createCalls += 1; },
    reloadAttempt: async () => null,
    findAppointment: async () => appointment,
  });
  assert.equal(result, appointment);
  assert.equal(createCalls, 0);
});

test('concurrent callback recovery returns the appointment committed by the winner', async () => {
  const appointment = { _id: 'appointment-1' };
  const result = await runIdempotentBooking({
    attempt: { ...attempt, status: 'created' },
    paymentId: 'pay_test',
    create: async () => { throw new Error('transaction lost the slot race'); },
    reloadAttempt: async () => ({ ...attempt, status: 'paid', paymentId: 'pay_test', appointmentId: appointment._id }),
    findAppointment: async () => appointment,
  });
  assert.equal(result, appointment);
});

test('simultaneous reservations for one slot have a single winner', async () => {
  const slot = { _id: 'slot-1', doctorId: 'doctor-1', status: 'available' };
  const model = {
    findOneAndUpdate: (query, update) => {
      const allowed = query.$or.some((condition) =>
        (condition.status === 'available' && slot.status === 'available') ||
        (condition.status === 'held' && condition.heldBy === slot.heldBy) ||
        (condition.status === 'held' && condition.holdExpiresAt?.$lt && slot.holdExpiresAt < condition.holdExpiresAt.$lt)
      );
      if (slot._id !== query._id || slot.doctorId !== query.doctorId || !allowed) return Promise.resolve(null);
      Object.assign(slot, update.$set);
      return Promise.resolve({ ...slot });
    },
  };
  const hold = (patientId) => reserveSlotHold(model, {
    slotId: 'slot-1', doctorId: 'doctor-1', patientId,
    now: new Date('2026-10-27T00:00:00Z'),
    holdExpiresAt: new Date('2026-10-27T00:05:00Z'),
  });
  const results = await Promise.all([hold('patient-1'), hold('patient-2')]);
  assert.equal(results.filter(Boolean).length, 1);
});

test('expiry update releases only a still-held expired slot', async () => {
  const slot = { _id: 'slot-2', status: 'held', holdExpiresAt: new Date('2026-10-26T23:00:00Z'), heldBy: 'patient-1' };
  const model = {
    findOneAndUpdate: (query, update) => {
      if (slot._id !== query._id || slot.status !== query.status || slot.holdExpiresAt >= query.holdExpiresAt.$lt) return Promise.resolve(null);
      Object.assign(slot, update.$set);
      delete slot.heldBy;
      delete slot.holdExpiresAt;
      return Promise.resolve({ ...slot });
    },
  };
  const released = await releaseExpiredSlotHold(model, slot._id, new Date('2026-10-27T00:00:00Z'));
  assert.equal(released.status, 'available');
  assert.equal(slot.heldBy, undefined);
});

test('notification is persisted once using its dedupe key', async () => {
  const notifications = new Map();
  const model = {
    async create(data) {
      if (notifications.has(data.dedupeKey)) throw Object.assign(new Error('duplicate'), { code: 11000 });
      const record = { ...data, _id: 'notification-1' };
      notifications.set(data.dedupeKey, record);
      return record;
    },
    async findOne(query) { return notifications.get(query.dedupeKey); },
  };
  const data = { userId: 'doctor-1', message: 'Confirmed', dedupeKey: 'appointment:1:doctor' };
  const first = await createNotificationRecord(model, data);
  const second = await createNotificationRecord(model, data);
  assert.equal(first.created, true);
  assert.equal(second.created, false);
  assert.equal(notifications.size, 1);
});

test('email failure leaves a retryable failed state and duplicate send claims are blocked', async () => {
  let status = 'pending';
  let sends = 0;
  let rejectSend;
  const model = {
    async findOneAndUpdate(_query, update) {
      if (!['pending', 'failed'].includes(status)) return null;
      status = update.$set.doctorEmailStatus;
      return {};
    },
    async updateOne(_query, update) { status = update.$set.doctorEmailStatus; },
  };
  const firstSend = sendAppointmentEmailOnce(model, 'appointment-1', 'doctorEmailStatus', async () => {
    sends += 1;
    await new Promise((_, reject) => { rejectSend = reject; });
  }, 'doctor confirmation');
  const duplicate = await sendAppointmentEmailOnce(model, 'appointment-1', 'doctorEmailStatus', async () => {
    sends += 1;
  }, 'doctor confirmation');
  assert.equal(duplicate, null);
  rejectSend(Object.assign(new Error('SMTP credentials'), { code: 'EAUTH' }));
  const failed = await firstSend;
  assert.equal(failed, false);
  assert.equal(status, 'failed');
  assert.equal(sends, 1);
});

test('failed payment releases only the slot hold owned by that patient', async () => {
  const slot = { _id: 'slot-failed', status: 'held', heldBy: 'patient-1' };
  const model = {
    findOneAndUpdate: (query, update) => {
      if (slot._id !== query._id || slot.status !== query.status || slot.heldBy !== query.heldBy) return Promise.resolve(null);
      Object.assign(slot, update.$set);
      delete slot.heldBy;
      return Promise.resolve({ ...slot });
    },
  };
  const wrongOwner = await releasePatientSlotHold(model, slot._id, 'patient-2');
  assert.equal(wrongOwner, null);
  assert.equal(slot.status, 'held');
  const released = await releasePatientSlotHold(model, slot._id, 'patient-1');
  assert.equal(released.status, 'available');
});