import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import ClientTrade from "../models/ClientTrade.js";
import AdminSignal from "../models/AdminSignal.js";
import AdminReview from "../models/AdminReview.js";
import CommissionLedger from "../models/CommissionLedger.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { round2 } from "../utils/calc.js";
import { computeSignalPerformance } from "../services/signalPoints.service.js";
import { computeHabitSummary } from "../services/habit.service.js";
import { forceLogoutUser } from "../socket/index.js";

function safeAdmin(admin) {
  return {
    id: admin._id,
    name: admin.name,
    email: admin.email,
    role: admin.role,
    isActive: admin.isActive,
    referralCode: admin.referralCode || null,
    referralClicks: admin.referralClicks || 0,
    commissionRates: admin.commissionRates || { referralPercent: 0, organicPercent: 0 },
    analystProfile: admin.analystProfile || { bio: "", tradingStyle: "", sebiRegNo: "" },
    createdAt: admin.createdAt,
    lastLoginAt: admin.lastLoginAt,
  };
}

function makeReferralCode(name = "ADMIN") {
  const base = String(name)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8) || "ADMIN";
  const rand = Math.random().toString(36).toUpperCase().slice(2, 6);
  return `RA_${base}${rand}`;
}

async function generateUniqueReferralCode(name) {
  for (let i = 0; i < 10; i += 1) {
    const code = makeReferralCode(name);
    const exists = await User.exists({ referralCode: code });
    if (!exists) return code;
  }
  return `RA_${Date.now().toString(36).toUpperCase()}`;
}

async function buildAdminStats(adminId) {
  const [referralClients, organicClients, totalClients, signals, reviewsAgg] = await Promise.all([
    User.countDocuments({ role: "client", assignedAdminId: adminId, acquisitionSource: "referral" }),
    User.countDocuments({ role: "client", assignedAdminId: adminId, acquisitionSource: "organic" }),
    User.countDocuments({ role: "client", assignedAdminId: adminId }),
    AdminSignal.find({ createdBy: adminId }).select("status resultType winPoints lossPoints points"),
    AdminReview.aggregate([
      { $match: { adminId: new mongoose.Types.ObjectId(adminId) } },
      { $group: { _id: "$adminId", avgRating: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]),
  ]);
  const perf = computeSignalPerformance(signals);
  const r = reviewsAgg[0];
  return {
    referralClients,
    organicClients,
    totalClients,
    accuracy: perf.winRate,
    totalSignals: perf.totalSignals,
    netPoints: perf.totalPoints,
    avgRating: r ? round2(r.avgRating) : 0,
    reviewCount: r?.count || 0,
    performance: perf,
  };
}

export const getOwnerStats = asyncHandler(async (_req, res) => {
  const [totalAdmins, activeAdmins, disabledAdmins, totalClients, referralClients, organicClients, unassignedClients, totalTrades, pendingCommissionAgg, paidCommissionAgg] = await Promise.all([
    User.countDocuments({ role: "admin" }),
    User.countDocuments({ role: "admin", isActive: true }),
    User.countDocuments({ role: "admin", isActive: false }),
    User.countDocuments({ role: "client" }),
    User.countDocuments({ role: "client", acquisitionSource: "referral" }),
    User.countDocuments({ role: "client", acquisitionSource: "organic" }),
    User.countDocuments({ role: "client", assignedAdminId: null }),
    ClientTrade.countDocuments({}),
    CommissionLedger.aggregate([{ $match: { status: "Pending" } }, { $group: { _id: null, total: { $sum: "$totalAmount" } } }]),
    CommissionLedger.aggregate([{ $match: { status: "Paid" } }, { $group: { _id: null, total: { $sum: "$totalAmount" } } }]),
  ]);

  res.json({
    stats: {
      totalAdmins,
      activeAdmins,
      disabledAdmins,
      totalClients,
      referralClients,
      organicClients,
      unassignedClients,
      totalPlatformTrades: totalTrades,
      pendingCommissions: round2(pendingCommissionAgg[0]?.total || 0),
      paidCommissions: round2(paidCommissionAgg[0]?.total || 0),
    },
  });
});

export const listAdmins = asyncHandler(async (_req, res) => {
  const admins = await User.find({ role: "admin" }).select("name email role isActive referralCode referralClicks commissionRates analystProfile createdAt lastLoginAt").lean();
  const items = await Promise.all(admins.map(async (a) => ({
    ...safeAdmin(a),
    stats: await buildAdminStats(a._id),
  })));
  items.sort((a, b) => (b.stats.totalClients - a.stats.totalClients) || (b.stats.accuracy - a.stats.accuracy));
  res.json({ items });
});

export const createAdmin = asyncHandler(async (req, res) => {
  const { name, email, password, commissionRates, analystProfile } = req.body || {};
  if (!name || !email || !password) throw new ApiError(400, "name, email, and password are required");
  if (String(password).length < 6) throw new ApiError(400, "Password must be at least 6 characters");

  const normalizedEmail = String(email).toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) throw new ApiError(409, "An account with this email already exists");

  const hashed = await bcrypt.hash(String(password), 10);
  const referralCode = await generateUniqueReferralCode(name);
  const admin = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    password: hashed,
    role: "admin",
    isActive: true,
    referralCode,
    commissionRates: {
      referralPercent: Math.max(0, Number(commissionRates?.referralPercent) || 0),
      organicPercent: Math.max(0, Number(commissionRates?.organicPercent) || 0),
    },
    analystProfile: {
      bio: (analystProfile?.bio || "").toString().trim(),
      tradingStyle: (analystProfile?.tradingStyle || "").toString().trim(),
      sebiRegNo: (analystProfile?.sebiRegNo || "").toString().trim(),
    },
  });

  res.status(201).json({ admin: safeAdmin(admin) });
});

export const updateAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid admin id");
  const admin = await User.findOne({ _id: id, role: "admin" });
  if (!admin) throw new ApiError(404, "Admin not found");

  const { name, commissionRates, analystProfile } = req.body || {};
  if (name !== undefined) admin.name = String(name).trim();
  if (commissionRates) {
    if (commissionRates.referralPercent !== undefined) admin.commissionRates.referralPercent = Math.max(0, Number(commissionRates.referralPercent) || 0);
    if (commissionRates.organicPercent !== undefined) admin.commissionRates.organicPercent = Math.max(0, Number(commissionRates.organicPercent) || 0);
  }
  if (analystProfile) {
    if (analystProfile.bio !== undefined) admin.analystProfile.bio = String(analystProfile.bio).trim();
    if (analystProfile.tradingStyle !== undefined) admin.analystProfile.tradingStyle = String(analystProfile.tradingStyle).trim();
    if (analystProfile.sebiRegNo !== undefined) admin.analystProfile.sebiRegNo = String(analystProfile.sebiRegNo).trim();
  }
  await admin.save();
  res.json({ admin: safeAdmin(admin) });
});

export const toggleAdminActive = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid admin id");
  const admin = await User.findOne({ _id: id, role: "admin" });
  if (!admin) throw new ApiError(404, "Admin not found");

  const nextActive = typeof req.body?.isActive === "boolean" ? req.body.isActive : !admin.isActive;
  admin.isActive = nextActive;
  await admin.save();

  // Instant live kick-out when disabled.
  if (!nextActive) {
    const io = req.app.get("io");
    await forceLogoutUser(io, admin._id, "You are not authorized");
  }

  res.json({
    admin: safeAdmin(admin),
    message: nextActive ? "Admin enabled" : "Admin disabled and logged out",
  });
});

export const generateAdminReferralCode = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid admin id");
  const admin = await User.findOne({ _id: id, role: "admin" });
  if (!admin) throw new ApiError(404, "Admin not found");

  admin.referralCode = await generateUniqueReferralCode(admin.name);
  await admin.save();

  res.json({
    admin: safeAdmin(admin),
    referralCode: admin.referralCode,
    referralLink: `/signup?ref=${encodeURIComponent(admin.referralCode)}`,
  });
});

export const getAdminDetail = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid admin id");
  const admin = await User.findOne({ _id: id, role: "admin" }).select("-password").lean();
  if (!admin) throw new ApiError(404, "Admin not found");

  const [stats, clients, reviews, recentSignals] = await Promise.all([
    buildAdminStats(admin._id),
    User.find({ role: "client", assignedAdminId: admin._id }).select("name email isActive acquisitionSource createdAt lastLoginAt").sort({ createdAt: -1 }).lean(),
    AdminReview.find({ adminId: admin._id }).populate("clientId", "name email").sort({ createdAt: -1 }).limit(20).lean(),
    AdminSignal.find({ createdBy: admin._id }).sort({ createdAt: -1 }).limit(20).lean(),
  ]);

  res.json({ admin: { ...safeAdmin(admin) }, stats, clients, reviews, recentSignals });
});

export const listAllClients = asyncHandler(async (_req, res) => {
  const clients = await User.find({ role: "client" })
    .select("name email isActive assignedAdminId acquisitionSource createdAt lastLoginAt")
    .populate("assignedAdminId", "name email referralCode")
    .sort({ createdAt: -1 })
    .lean();
  res.json({ items: clients });
});

export const getClientDetailForOwner = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid client id");

  const client = await User.findOne({ _id: id, role: "client" }).select("-password").populate("assignedAdminId", "name email referralCode isActive");
  if (!client) throw new ApiError(404, "Client not found");

  const [recentTrades, habits] = await Promise.all([
    ClientTrade.find({ user: id }).sort({ tradeDate: -1 }).limit(50),
    computeHabitSummary(id),
  ]);

  const mistakeBreakdown = await ClientTrade.aggregate([
    { $match: { user: new mongoose.Types.ObjectId(id), emotionTag: { $nin: ["", "RULE_FOLLOWED"] } } },
    { $group: { _id: "$emotionTag", count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);

  res.json({
    client,
    habits,
    mistakeBreakdown: mistakeBreakdown.map((m) => ({ tag: m._id, count: m.count })),
    recentTrades,
  });
});

export const assignClientToAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params; // client id
  const { adminId } = req.body || {};
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid client id");
  if (!mongoose.isValidObjectId(adminId)) throw new ApiError(400, "Invalid admin id");

  const [client, admin] = await Promise.all([
    User.findOne({ _id: id, role: "client" }),
    User.findOne({ _id: adminId, role: "admin", isActive: true }).select("_id name"),
  ]);
  if (!client) throw new ApiError(404, "Client not found");
  if (!admin) throw new ApiError(404, "Active admin not found");

  client.assignedAdminId = admin._id;
  // Keep acquisitionSource as-is if already set; otherwise mark as organic (owner-assigned).
  if (!client.acquisitionSource) client.acquisitionSource = "organic";
  await client.save();

  res.json({
    message: "Client assigned to admin",
    client: { id: client._id, name: client.name, assignedAdminId: admin._id, acquisitionSource: client.acquisitionSource },
  });
});

// ---- Commission ledger ----
export const listCommissionLedger = asyncHandler(async (req, res) => {
  const { adminId, month, status } = req.query;
  const q = {};
  if (adminId && mongoose.isValidObjectId(adminId)) q.adminId = adminId;
  if (month) q.month = String(month);
  if (status) q.status = String(status);

  const items = await CommissionLedger.find(q)
    .populate("adminId", "name email referralCode commissionRates")
    .sort({ month: -1, createdAt: -1 })
    .limit(200);
  res.json({ items });
});

export const upsertCommissionLedger = asyncHandler(async (req, res) => {
  const { adminId, month, referralClientsCount, organicClientsCount, totalAmount, status, notes } = req.body || {};
  if (!mongoose.isValidObjectId(adminId)) throw new ApiError(400, "Invalid admin id");
  if (!month || !/^\d{4}-\d{2}$/.test(String(month))) throw new ApiError(400, "month must be YYYY-MM");

  const admin = await User.findOne({ _id: adminId, role: "admin" }).select("_id");
  if (!admin) throw new ApiError(404, "Admin not found");

  const update = {};
  if (referralClientsCount !== undefined) update.referralClientsCount = Math.max(0, Number(referralClientsCount) || 0);
  if (organicClientsCount !== undefined) update.organicClientsCount = Math.max(0, Number(organicClientsCount) || 0);
  if (totalAmount !== undefined) update.totalAmount = Math.max(0, Number(totalAmount) || 0);
  if (status !== undefined) {
    if (!["Pending", "Paid"].includes(status)) throw new ApiError(400, "Invalid status");
    update.status = status;
    update.paidAt = status === "Paid" ? new Date() : null;
  }
  if (notes !== undefined) update.notes = String(notes).trim();

  const item = await CommissionLedger.findOneAndUpdate(
    { adminId, month: String(month) },
    { $set: update, $setOnInsert: { adminId, month: String(month) } },
    { new: true, upsert: true, runValidators: true }
  ).populate("adminId", "name email referralCode commissionRates");

  res.status(201).json({ item });
});

export const updateCommissionStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid ledger id");
  if (!["Pending", "Paid"].includes(status)) throw new ApiError(400, "Invalid status");

  const item = await CommissionLedger.findByIdAndUpdate(
    id,
    { $set: { status, paidAt: status === "Paid" ? new Date() : null } },
    { new: true }
  ).populate("adminId", "name email referralCode");
  if (!item) throw new ApiError(404, "Ledger entry not found");
  res.json({ item });
});
