export const createNotificationRecord = async (model, data) => {
  try {
    return { notification: await model.create(data), created: true };
  } catch (error) {
    if (!data.dedupeKey || error.code !== 11000) throw error;
    return { notification: await model.findOne({ dedupeKey: data.dedupeKey }), created: false };
  }
};