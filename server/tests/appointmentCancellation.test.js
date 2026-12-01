import test from 'node:test';
import assert from 'node:assert/strict';
import ApiError from '../src/utils/ApiError.js';
import { cancelAppointmentInTransaction } from '../src/modules/appointment/appointmentCancellation.js';

const makeModels = ({ appointment = { _id: 'appointment-1', slotId: 'slot-1' }, slot = null } = {}) => {
  const calls = [];
  return {
    calls,
    Appointment: {
      async findOneAndUpdate(filter, update, options) {
        calls.push({ model: 'appointment', filter, update, options });
        return appointment;
      },
    },
    Slot: {
      async findOneAndUpdate(filter, update, options) {
        calls.push({ model: 'slot', filter, update, options });
        return slot;
      },
    },
  };
};

test('cancels only active appointments and releases their linked booked slot', async () => {
  const session = {};
  const cancelledAt = new Date('2026-12-01T00:00:00Z');
  const models = makeModels({
    slot: { _id: 'slot-1', status: 'available', date: cancelledAt },
  });

  const result = await cancelAppointmentInTransaction({
    ...models,
    session,
    appointmentId: 'appointment-1',
    patientId: 'patient-1',
    reason: 'Schedule conflict',
    cancelledAt,
  });

  assert.equal(result.slot.date, cancelledAt);
  assert.deepEqual(models.calls[0].filter, {
    _id: 'appointment-1',
    patientId: 'patient-1',
    status: { $in: ['pending', 'confirmed'] },
  });
  assert.deepEqual(models.calls[1].filter, {
    _id: 'slot-1',
    appointmentId: 'appointment-1',
    status: 'booked',
  });
  assert.equal(models.calls[0].options.session, session);
  assert.equal(models.calls[1].options.session, session);
});

test('does not release a slot if the appointment transition lost a race', async () => {
  const models = makeModels({ appointment: null });

  await assert.rejects(
    cancelAppointmentInTransaction({
      ...models,
      session: {},
      appointmentId: 'appointment-1',
      patientId: 'patient-1',
      reason: 'Schedule conflict',
    }),
    (error) => error instanceof ApiError && error.statusCode === 409
  );
  assert.equal(models.calls.length, 1);
});

test('rejects releasing a slot that is not booked for this appointment', async () => {
  const models = makeModels();

  await assert.rejects(
    cancelAppointmentInTransaction({
      ...models,
      session: {},
      appointmentId: 'appointment-1',
      reason: 'Administrative cancellation',
    }),
    (error) => error instanceof ApiError && error.statusCode === 409
  );
  assert.equal(models.calls.length, 2);
});
