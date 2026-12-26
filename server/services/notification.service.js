import Notification from "../models/Notification.js";
import User from "../models/User.js";

export async function createNotification(payload) {
  return Notification.create(payload);
}

export async function createUserNotification(userId, data) {
  return createNotification({
    user: userId,
    audience: "USER",
    ...data,
  });
}

export async function createNotificationsForAllClients(data) {
  const clients = await User.find({ role: "client", isActive: true }).select("_id");
  if (!clients.length) return [];
  const docs = clients.map((c) => ({
    user: c._id,
    audience: "ALL_CLIENTS",
    ...data,
  }));
  return Notification.insertMany(docs);
}

export async function getUnreadCount(userId) {
  return Notification.countDocuments({
    $or: [{ user: userId }, { audience: "ALL_CLIENTS", user: null }],
    isRead: false,
  });
}

export async function createHabitHighlightNotification(userId, highlight) {
  if (!highlight?.key || !highlight?.message) return null;
  const dayKey = new Date().toISOString().slice(0, 10);
  const title = `Habit Alert: ${highlight.label}`;
  const existing = await Notification.findOne({
    user: userId,
    type: "HABIT_ALERT",
    "meta.key": highlight.key,
    "meta.dayKey": dayKey,
  }).lean();
  if (existing) return existing;

  return Notification.create({
    user: userId,
    audience: "USER",
    type: "HABIT_ALERT",
    title,
    message: highlight.message,
    meta: { key: highlight.key, count: highlight.count, dayKey, severity: "warning", link: "/client" },
  });
}