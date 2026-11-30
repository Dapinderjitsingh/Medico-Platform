export const reserveSlotHold = (Slot, { slotId, doctorId, patientId, now, holdExpiresAt }) =>
  Slot.findOneAndUpdate(
    {
      _id: slotId,
      doctorId,
      $or: [
        { status: 'available' },
        { status: 'held', heldBy: patientId },
        { status: 'held', holdExpiresAt: { $lt: now } },
      ],
    },
    { $set: { status: 'held', heldBy: patientId, holdExpiresAt } },
    { new: true }
  );

export const releaseExpiredSlotHold = (Slot, slotId, now = new Date()) =>
  Slot.findOneAndUpdate(
    { _id: slotId, status: 'held', holdExpiresAt: { $lt: now } },
    { $set: { status: 'available' }, $unset: { heldBy: '', holdExpiresAt: '' } },
    { new: true }
  );

export const releasePatientSlotHold = (Slot, slotId, patientId) =>
  Slot.findOneAndUpdate(
    { _id: slotId, status: 'held', heldBy: patientId },
    { $set: { status: 'available' }, $unset: { heldBy: '', holdExpiresAt: '' } },
    { new: true }
  );