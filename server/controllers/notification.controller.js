import Notification from "../models/Notification.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";

export const getMyNotifications = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, unreadOnly } = req.query;
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const skip = (pageNum - 1) * limitNum;

  const q = {
    $or: [{ user: req.user.id }, { audience: "ALL_CLIENTS" }],
  };
  if (unreadOnly === "true") q.isRead = false;

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(q).sort({ createdAt: -1 }).skip(skip).limit(limitNum),
    Notification.countDocuments(q),
    Notification.countDocuments({
      $or: [{ user: req.user.id }, { audience: "ALL_CLIENTS" }],
      isRead: false,
    }),
  ]);

  res.json({ items, total, unreadCount, page: pageNum, pages: Math.ceil(total / limitNum) });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const n = await Notification.findOneAndUpdate(
    { _id: req.params.id, $or: [{ user: req.user.id }, { audience: "ALL_CLIENTS" }] },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  );
  if (!n) throw new ApiError(404, "Notification not found");
  res.json({ notification: n });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { $or: [{ user: req.user.id }, { audience: "ALL_CLIENTS" }], isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  res.json({ success: true });
});