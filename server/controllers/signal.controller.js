import AdminSignal from "../models/AdminSignal.js";
import Notification from "../models/Notification.js";
import User from "../models/User.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { calculateSignalClose, computeSignalPerformance } from "../services/signalPoints.service.js";
import { toNum } from "../utils/calc.js";
import { SOCKET_EVENTS } from "../socket/events.js";

function normalizeSignalPayload(body) {
  return {
    contract: body.contract?.toString().trim(),
    indexName: (body.indexName || "NIFTY").toString().toUpperCase(),
    expiry: body.expiry?.toString().trim() || "",
    strike: body.strike === "" || body.strike === null || body.strike === undefined ? null : toNum(body.strike),
    optionType: body.optionType || "",
    action: body.action,
    entryPrice: toNum(body.entryPrice),
    stopLoss: toNum(body.stopLoss),
    target1: toNum(body.target1),
    target2: body.target2 === "" || body.target2 === null || body.target2 === undefined ? null : toNum(body.target2),
    logicRemarks: body.logicRemarks?.toString().trim() || "",
  };
}

function validateSignalPayload(p) {
  if (!p.contract) throw new ApiError(400, "Contract is required");
  if (!["BUY", "SELL"].includes(p.action)) throw new ApiError(400, "Action must be BUY or SELL");
  if (!(p.entryPrice > 0)) throw new ApiError(400, "Entry price must be greater than 0");
  if (!(p.stopLoss > 0)) throw new ApiError(400, "Stop loss must be greater than 0");
  if (!(p.target1 > 0)) throw new ApiError(400, "Target 1 must be greater than 0");
}

function resolveScopeAdminId(req) {
  // Admin manages their own signals. Client sees their assigned admin's signals.
  if (req.user?.role === "admin") return String(req.user.id);
  if (req.user?.role === "client") return req.user.assignedAdminId ? String(req.user.assignedAdminId) : null;
  // Owner (or others) can optionally pass adminId for drill-down; default no scope.
  if (req.user?.role === "owner") return req.query.adminId ? String(req.query.adminId) : null;
  return null;
}

async function notifyAssignedClients({ adminId, title, message, type, meta, ioEvent, ioPayload, io }) {
  const clients = await User.find({ role: "client", isActive: true, assignedAdminId: adminId }).select("_id");
  if (clients.length) {
    const docs = clients.map((c) => ({
      user: c._id,
      audience: "USER",
      type,
      title,
      message,
      meta,
    }));
    await Notification.insertMany(docs);
  }
  if (io && ioEvent) {
    // Emit only to this admin's connected clients (and the admin room).
    io.to(`admin_room_${adminId}`).emit(ioEvent, ioPayload);
  }
}

export const createSignal = asyncHandler(async (req, res) => {
  const payload = normalizeSignalPayload(req.body);
  validateSignalPayload(payload);

  const signal = await AdminSignal.create({
    ...payload,
    createdBy: req.user.id,
    status: "ACTIVE",
    resultType: "PENDING",
    publishedAt: new Date(),
  });

  const io = req.app.get("io");
  await notifyAssignedClients({
    adminId: String(req.user.id),
    title: "New admin trade signal",
    message: `${signal.action} ${signal.contract} @ ${signal.entryPrice} | SL ${signal.stopLoss} | T1 ${signal.target1}`,
    type: "ADMIN_SIGNAL_NEW",
    meta: { signalId: signal._id, adminId: String(req.user.id), link: "/client/live-signals", severity: "info" },
    ioEvent: SOCKET_EVENTS.NEW_ADMIN_TRADE,
    ioPayload: { signal },
    io,
  });

  res.status(201).json({ signal });
});

export const getActiveSignals = asyncHandler(async (req, res) => {
  const adminId = resolveScopeAdminId(req);
  if (!adminId) return res.json({ items: [] });
  const items = await AdminSignal.find({ status: "ACTIVE", createdBy: adminId }).sort({ publishedAt: -1, createdAt: -1 });
  res.json({ items });
});

export const getCompletedSignals = asyncHandler(async (req, res) => {
  const adminId = resolveScopeAdminId(req);
  if (!adminId) return res.json({ items: [], total: 0, page: 1, pages: 0 });

  const { limit = 50, page = 1 } = req.query;
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
  const skip = (pageNum - 1) * limitNum;

  const q = { status: { $in: ["TARGET_HIT", "SL_HIT", "CLOSED"] }, createdBy: adminId };
  const [items, total] = await Promise.all([
    AdminSignal.find(q).sort({ closedAt: -1, updatedAt: -1 }).skip(skip).limit(limitNum),
    AdminSignal.countDocuments(q),
  ]);
  res.json({ items, total, page: pageNum, pages: Math.ceil(total / limitNum) });
});

export const getSignalPerformance = asyncHandler(async (req, res) => {
  const adminId = resolveScopeAdminId(req);
  if (!adminId) {
    return res.json({ performance: { totalSignals: 0, wins: 0, losses: 0, breakeven: 0, winRate: 0, totalPoints: 0, winPoints: 0, lossPoints: 0 } });
  }
  const signals = await AdminSignal.find({ status: { $ne: "ACTIVE" }, createdBy: adminId }).select("status resultType winPoints lossPoints points");
  const performance = computeSignalPerformance(signals);
  res.json({ performance });
});

export const closeSignal = asyncHandler(async (req, res) => {
  const { status, exitPrice, proofNote } = req.body;
  const allowed = ["TARGET_HIT", "SL_HIT", "CLOSED"];
  if (!allowed.includes(status)) throw new ApiError(400, "Invalid close status");

  const signal = await AdminSignal.findById(req.params.id);
  if (!signal) throw new ApiError(404, "Signal not found");
  // Admin can only close their own signals.
  if (req.user?.role === "admin" && String(signal.createdBy) !== String(req.user.id)) {
    throw new ApiError(403, "Forbidden: cannot modify another admin's signal");
  }
  if (signal.status !== "ACTIVE") throw new ApiError(400, "Signal is already closed");

  const resolvedExitPrice =
    exitPrice !== undefined && exitPrice !== null && exitPrice !== ""
      ? toNum(exitPrice)
      : status === "TARGET_HIT"
      ? signal.target1
      : status === "SL_HIT"
      ? signal.stopLoss
      : null;

  if (resolvedExitPrice === null || !(resolvedExitPrice >= 0)) {
    throw new ApiError(400, "Exit price is required");
  }

  const calc = calculateSignalClose({
    action: signal.action,
    entryPrice: signal.entryPrice,
    exitPrice: resolvedExitPrice,
  });

  signal.status = status;
  signal.exitPrice = resolvedExitPrice;
  signal.closedAt = new Date();
  signal.points = calc.points;
  signal.winPoints = calc.winPoints;
  signal.lossPoints = calc.lossPoints;
  signal.resultType = calc.resultType;
  if (proofNote !== undefined) signal.proofNote = String(proofNote).trim();
  await signal.save();

  const performanceSignals = await AdminSignal.find({ status: { $ne: "ACTIVE" }, createdBy: signal.createdBy }).select("status resultType winPoints lossPoints points");
  const performance = computeSignalPerformance(performanceSignals);

  const io = req.app.get("io");
  await notifyAssignedClients({
    adminId: String(signal.createdBy),
    title: `Signal closed: ${status.replace("_", " ")}`,
    message: `${signal.contract} closed at ${signal.exitPrice}. Points: ${signal.points > 0 ? "+" : ""}${signal.points}`,
    type: "ADMIN_SIGNAL_CLOSED",
    meta: { signalId: signal._id, adminId: String(signal.createdBy), link: "/client/live-signals", severity: signal.points >= 0 ? "success" : "warning" },
    ioEvent: SOCKET_EVENTS.TRADE_CLOSED,
    ioPayload: { signal, performance },
    io,
  });

  res.json({ signal, performance });
});

export const uploadSignalProof = asyncHandler(async (req, res) => {
  const signal = await AdminSignal.findById(req.params.id);
  if (!signal) throw new ApiError(404, "Signal not found");
  if (req.user?.role === "admin" && String(signal.createdBy) !== String(req.user.id)) {
    throw new ApiError(403, "Forbidden: cannot modify another admin's signal");
  }
  if (!req.file) throw new ApiError(400, "Proof image file is required");

  // Store local path (served by /uploads static). Can be swapped to Cloudinary URL later.
  const relativeUrl = `/uploads/proofs/${req.file.filename}`;
  signal.proofImageUrl = relativeUrl;
  if (req.body.proofNote !== undefined) signal.proofNote = String(req.body.proofNote).trim();
  await signal.save();

  res.json({ signal, proofImageUrl: relativeUrl });
});

export const getSignalsOverview = asyncHandler(async (req, res) => {
  const adminId = resolveScopeAdminId(req);
  if (!adminId) {
    return res.json({ active: [], completed: [], performance: { totalSignals: 0, wins: 0, losses: 0, breakeven: 0, winRate: 0, totalPoints: 0, winPoints: 0, lossPoints: 0 } });
  }
  const [active, completed, allClosed] = await Promise.all([
    AdminSignal.find({ status: "ACTIVE", createdBy: adminId }).sort({ publishedAt: -1 }),
    AdminSignal.find({ status: { $ne: "ACTIVE" }, createdBy: adminId }).sort({ closedAt: -1 }).limit(20),
    AdminSignal.find({ status: { $ne: "ACTIVE" }, createdBy: adminId }).select("status resultType winPoints lossPoints points"),
  ]);
  const performance = computeSignalPerformance(allClosed);
  res.json({ active, completed, performance });
});
