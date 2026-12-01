import test from 'node:test';
import assert from 'node:assert/strict';

import { cancelAppointmentSchema } from '../src/modules/appointment/appointment.validation.js';

test('accepts a valid cancellation reason and trims whitespace', () => {
  const result = cancelAppointmentSchema.safeParse({
    body: { reason: '  Patient unavailable  ' },
    params: { id: 'appointment-1' },
  });

  assert.equal(result.success, true);
  assert.equal(result.data.body.reason, 'Patient unavailable');
});

test('rejects an empty cancellation reason', () => {
  const result = cancelAppointmentSchema.safeParse({
    body: { reason: '' },
    params: { id: 'appointment-1' },
  });

  assert.equal(result.success, false);
});

test('rejects a whitespace-only cancellation reason', () => {
  const result = cancelAppointmentSchema.safeParse({
    body: { reason: '     ' },
    params: { id: 'appointment-1' },
  });

  assert.equal(result.success, false);
});

test('rejects cancellation reasons longer than 300 characters', () => {
  const result = cancelAppointmentSchema.safeParse({
    body: { reason: 'a'.repeat(301) },
    params: { id: 'appointment-1' },
  });

  assert.equal(result.success, false);
});