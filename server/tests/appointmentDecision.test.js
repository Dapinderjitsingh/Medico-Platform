import test from 'node:test';
import assert from 'node:assert/strict';
import ApiError from '../src/utils/ApiError.js';
import { buildDecisionUpdates, validateAppointmentDecision } from '../src/modules/appointment/appointmentDecision.js';
import { trySendEmail } from '../src/utils/trySendEmail.js';

const doctorId = 'doctor-1';
const otherDoctorId = 'doctor-2';

const pendingAppointment = (overrides = {}) => ({
  doctorId,
  status: 'pending',
  payment: { status: 'paid' },
  ...overrides,
});

const expectApiError = (callback, statusCode) => {
  assert.throws(callback, (error) => error instanceof ApiError && error.statusCode === statusCode);
};

test('only assigned doctor can review; another doctor is forbidden', () => {
  assert.deepEqual(
    validateAppointmentDecision({ appointment: pendingAppointment(), actorId: doctorId, role: 'doctor', decision: 'confirmed' }),
    { idempotent: false }
  );
  expectApiError(
    () => validateAppointmentDecision({ appointment: pendingAppointment(), actorId: otherDoctorId, role: 'doctor', decision: 'confirmed' }),
    403
  );
});

test('admin can review an appointment without doctor ownership', () => {
  assert.deepEqual(
    validateAppointmentDecision({ appointment: pendingAppointment(), actorId: 'admin-1', role: 'admin', decision: 'confirmed' }),
    { idempotent: false }
  );
});

test('repeating the same decision is idempotent', () => {
  assert.deepEqual(
    validateAppointmentDecision({ appointment: pendingAppointment({ status: 'confirmed' }), actorId: doctorId, role: 'doctor', decision: 'confirmed' }),
    { idempotent: true }
  );
});

test('conflicting and invalid transitions are rejected', () => {
  expectApiError(
    () => validateAppointmentDecision({ appointment: pendingAppointment({ status: 'rejected' }), actorId: doctorId, role: 'doctor', decision: 'confirmed' }),
    409
  );
  expectApiError(
    () => validateAppointmentDecision({ appointment: pendingAppointment({ status: 'completed' }), actorId: doctorId, role: 'doctor', decision: 'rejected' }),
    409
  );
  expectApiError(
    () => validateAppointmentDecision({ appointment: pendingAppointment({ payment: undefined }), actorId: doctorId, role: 'doctor', decision: 'confirmed' }),
    409
  );
});

test('rejecting a paid appointment records refund follow-up and reason', () => {
  const decidedAt = new Date('2026-10-27T00:00:00.000Z');
  assert.deepEqual(
    buildDecisionUpdates(pendingAppointment(), 'rejected', 'Unavailable', decidedAt),
    {
      status: 'rejected',
      rejectedAt: decidedAt,
      cancellationReason: 'Unavailable',
      patientDecisionEmailStatus: 'pending',
      'payment.refundStatus': 'refund_required',
    }
  );
});

test('email failure is contained and returns a retryable failure result', async () => {
  const logged = [];
  const sent = await trySendEmail(
    async () => { throw new Error('SMTP authentication detail'); },
    'appointment notification',
    (message) => logged.push(message)
  );
  assert.equal(sent, false);
  assert.deepEqual(logged, ['[Email] appointment notification failed (UNKNOWN)']);
  assert.equal(logged.some((message) => message.includes('SMTP authentication detail')), false);
});