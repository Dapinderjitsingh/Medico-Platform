import test from 'node:test';
import assert from 'node:assert/strict';
import ApiError from '../src/utils/ApiError.js';
import { toggleSlotBlock } from '../src/modules/doctor/slotBlocking.js';

const makeSlotModel = (slot, changeBeforeUpdate = false) => ({
  async findOne(query) {
    return query._id === slot._id && query.doctorId === slot.doctorId ? { ...slot } : null;
  },
  async findOneAndUpdate(query, update) {
    if (changeBeforeUpdate) slot.status = 'booked';
    if (query._id !== slot._id || query.doctorId !== slot.doctorId || query.status !== slot.status) return null;
    Object.assign(slot, update.$set);
    return { ...slot };
  },
});

test('atomically blocks and unblocks an available slot', async () => {
  const slot = { _id: 'slot-1', doctorId: 'doctor-1', status: 'available' };
  const model = makeSlotModel(slot);

  assert.equal((await toggleSlotBlock(model, 'doctor-1', 'slot-1')).status, 'blocked');
  assert.equal((await toggleSlotBlock(model, 'doctor-1', 'slot-1')).status, 'available');
});

test('does not alter a slot that became booked after it was read', async () => {
  const slot = { _id: 'slot-1', doctorId: 'doctor-1', status: 'available' };

  await assert.rejects(
    toggleSlotBlock(makeSlotModel(slot, true), 'doctor-1', 'slot-1'),
    (error) => error instanceof ApiError && error.statusCode === 409
  );
  assert.equal(slot.status, 'booked');
});

test('rejects held and booked slots instead of changing their state', async () => {
  for (const [status, expectedStatusCode] of [['held', 409], ['booked', 400]]) {
    const slot = { _id: 'slot-1', doctorId: 'doctor-1', status };
    await assert.rejects(
      toggleSlotBlock(makeSlotModel(slot), 'doctor-1', 'slot-1'),
      (error) => error instanceof ApiError && error.statusCode === expectedStatusCode
    );
    assert.equal(slot.status, status);
  }
});
