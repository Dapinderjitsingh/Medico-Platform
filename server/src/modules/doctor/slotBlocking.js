import ApiError from '../../utils/ApiError.js';

export const toggleSlotBlock = async (slotModel, doctorId, slotId) => {
  const slot = await slotModel.findOne({ _id: slotId, doctorId });
  if (!slot) throw new ApiError(404, 'Slot not found');
  if (!['available', 'blocked'].includes(slot.status)) {
    throw new ApiError(
      slot.status === 'booked' ? 400 : 409,
      slot.status === 'booked'
        ? 'Cannot block a booked slot'
        : 'Only available or blocked slots can be changed'
    );
  }

  const status = slot.status === 'blocked' ? 'available' : 'blocked';
  const updated = await slotModel.findOneAndUpdate(
    { _id: slotId, doctorId, status: slot.status },
    { $set: { status } },
    { new: true }
  );
  if (!updated) throw new ApiError(409, 'Slot status changed; refresh and try again');

  return updated;
};
