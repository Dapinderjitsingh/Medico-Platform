import Notification from './notification.model.js';
import ApiError from '../../utils/ApiError.js';
import { emitUserNotification } from '../../socket/index.js';
import { createNotificationRecord } from './notificationRecord.js';

export const createNotification = async ({ userId, type, title, message, meta }) => {
  const notification = await Notification.create({ userId, type, title, message, meta });
  emitUserNotification(userId.toString(), notification);
  return notification;
};

export const createNotificationOnce = async ({ userId, type, title, message, meta, dedupeKey }) => {
  const result = await createNotificationRecord(Notification, {
    userId, type, title, message, meta, dedupeKey,
  });
  if (result.notification) emitUserNotification(userId.toString(), result.notification);
  return result.notification;
};

export const getMyNotifications = async (userId, query) => {
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(50, parseInt(query.limit) || 20);
  const skip = (page - 1) * limit;

  const filter = { userId };
  if (query.isRead !== undefined) filter.isRead = query.isRead === 'true';

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ userId, isRead: false }),
  ]);

  return {
    notifications,
    unreadCount,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

export const markAsRead = async (userId, notificationId) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { isRead: true },
    { new: true }
  );
  if (!notification) throw new ApiError(404, 'Notification not found');
  return notification;
};

export const markAllAsRead = async (userId) => {
  await Notification.updateMany({ userId, isRead: false }, { isRead: true });
};
