import mongoose from "mongoose";
import User from "../models/User.js";
import ClientTrade from "../models/ClientTrade.js";
import JournalSetting from "../models/JournalSetting.js";
import CommissionLedger from "../models/CommissionLedger.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { computeHabitSummary } from "../services/habit.service.js";
import { round2 } from "../utils/calc.js";

function scopedClientMatch(req) {
  // Admin sees only clients assigned to them. (Owner uses separate /api/owner APIs.)
  return { role: "client", assignedAdminId: req.user.id };
}

export const getDashboardStats = asyncHandler(async (req, res) => {
  const clientMatch = scopedClientMatch(req);
  const assignedClientIds = await User.find(clientMatch).distinct("_id");

  const [totalClients, tradeAgg] = await Promise.all([
    User.countDocuments(clientMatch),
    assignedClientIds.length
      ? ClientTrade.aggregate([
          { $match: { user: { $in: assignedClientIds } } },
          {
            $group: {
              _id: null,
              totalTrades: { $sum: 1 },
              totalNetPnl: { $sum: "$netPnl" },
              wins: { $sum: { $cond: [{ $eq: ["$outcome", "WIN"] }, 1, 0] } },
              losses: { $sum: { $cond: [{ $eq: ["$outcome", "LOSS"] }, 1, 0] } },
            },
          },
        ])
      : [],
  ]);

  const t = tradeAgg[0] || { totalTrades: 0, totalNetPnl: 0, wins: 0, losses: 0 };
  res.json({
    stats: {
      // Keep existing field names so the admin UI continues to work.
      totalUsers: totalClients,
      totalClients,
      activeTraders: assignedClientIds.length ? (await ClientTrade.distinct("user", { user: { $in: assignedClientIds } })).length : 0,
      totalTrades: t.totalTrades || 0,
      platformNetPnl: round2(t.totalNetPnl || 0),
      platformWinRate: t.totalTrades ? round2((t.wins / t.totalTrades) * 100) : 0,
      platformLossRate: t.totalTrades ? round2((t.losses / t.totalTrades) * 100) : 0,
    },
  });
});

export const getClientsOverview = asyncHandler(async (req, res) => {
  const clients = await User.find(scopedClientMatch(req))
    .select("name email createdAt lastLoginAt isActive tradingProfile assignedAdminId acquisitionSource")
    .lean();

  const clientIds = clients.map((c) => c._id);
  const agg = clientIds.length
    ? await ClientTrade.aggregate([
        { $match: { user: { $in: clientIds } } },
        {
          $group: {
            _id: "$user",
            totalTrades: { $sum: 1 },
            netPnl: { $sum: "$netPnl" },
            wins: { $sum: { $cond: [{ $eq: ["$outcome", "WIN"] }, 1, 0] } },
            losses: { $sum: { $cond: [{ $eq: ["$outcome", "LOSS"] }, 1, 0] } },
            fomoCount: { $sum: { $cond: [{ $eq: ["$emotionTag", "FOMO"] }, 1, 0] } },
            revengeCount: { $sum: { $cond: [{ $eq: ["$emotionTag", "REVENGE_TRADE"] }, 1, 0] } },
            overtradingCount: { $sum: { $cond: [{ $eq: ["$emotionTag", "OVERTRADING"] }, 1, 0] } },
            slNotFollowed: { $sum: { $cond: [{ $eq: ["$followedStopLoss", false] }, 1, 0] } },
          },
        },
      ])
    : [];
  const byUser = new Map(agg.map((a) => [String(a._id), a]));

  const items = clients.map((c) => {
    const a = byUser.get(String(c._id));
    const totalTrades = a?.totalTrades || 0;
    const wins = a?.wins || 0;
    const losses = a?.losses || 0;
    return {
      ...c,
      metrics: {
        totalTrades,
        netPnl: round2(a?.netPnl || 0),
        winRate: totalTrades ? round2((wins / totalTrades) * 100) : 0,
        lossRate: totalTrades ? round2((losses / totalTrades) * 100) : 0,
        badHabitCount: (a?.fomoCount || 0) + (a?.revengeCount || 0) + (a?.overtradingCount || 0) + (a?.slNotFollowed || 0),
      },
    };
  }).sort((a, b) => b.metrics.totalTrades - a.metrics.totalTrades);

  res.json({ items });
});

export const getClientDetail = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid client id");

  // Strict scope: admin can only view their own assigned client.
  const client = await User.findOne({ _id: id, role: "client", assignedAdminId: req.user.id }).select("-password");
  if (!client) throw new ApiError(404, "Client not found");

  const [recentTrades, habits] = await Promise.all([
    ClientTrade.find({ user: id }).sort({ tradeDate: -1 }).limit(20),
    computeHabitSummary(id),
  ]);

  // Detailed mistake breakdown
  const mistakeBreakdown = await ClientTrade.aggregate([
    { $match: { user: new mongoose.Types.ObjectId(id), emotionTag: { $nin: ["", "RULE_FOLLOWED"] } } },
    { $group: { _id: "$emotionTag", count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);

  const ruleViolations = {
    stopLossNotFollowed: await ClientTrade.countDocuments({ user: id, followedStopLoss: false }),
    negativeTrades: await ClientTrade.countDocuments({ user: id, outcome: "LOSS" }),
    lowRRTrades: await ClientTrade.countDocuments({ user: id, riskRewardRatio: { $gt: 0, $lt: 1 } }),
  };

  res.json({
    client,
    habits,
    mistakeBreakdown: mistakeBreakdown.map((m) => ({ tag: m._id, count: m.count })),
    ruleViolations,
    recentTrades,
  });
});

// ---- Journal settings (rules/tags/announcements) ----
export const listJournalSettings = asyncHandler(async (req, res) => {
  const { type } = req.query;
  const q = {};
  if (type) q.type = type;
  const items = await JournalSetting.find(q).sort({ priority: -1, createdAt: -1 }).populate("createdBy", "name");
  res.json({ items });
});

export const createJournalSetting = asyncHandler(async (req, res) => {
  const { type, label, value, description, config, isActive, priority } = req.body;
  if (!type || !label) throw new ApiError(400, "type and label are required");
  const item = await JournalSetting.create({
    type,
    label: String(label).trim(),
    value: (value || "").toString().trim(),
    description: (description || "").toString().trim(),
    config: config || {},
    isActive: isActive !== false,
    priority: Number(priority) || 0,
    createdBy: req.user.id,
  });
  res.status(201).json({ item });
});

export const updateJournalSetting = asyncHandler(async (req, res) => {
  const item = await JournalSetting.findByIdAndUpdate(
    req.params.id,
    { $set: req.body },
    { new: true, runValidators: true }
  );
  if (!item) throw new ApiError(404, "Setting not found");
  res.json({ item });
});

export const deleteJournalSetting = asyncHandler(async (req, res) => {
  const item = await JournalSetting.findByIdAndDelete(req.params.id);
  if (!item) throw new ApiError(404, "Setting not found");
  res.json({ success: true });
});

export const getMyReferralStats = asyncHandler(async (req, res) => {
  const admin = await User.findById(req.user.id).select("name referralCode referralClicks commissionRates isActive");
  if (!admin) throw new ApiError(404, "Admin not found");

  const [referralClients, organicClients, ledger] = await Promise.all([
    User.countDocuments({ role: "client", assignedAdminId: req.user.id, acquisitionSource: "referral" }),
    User.countDocuments({ role: "client", assignedAdminId: req.user.id, acquisitionSource: "organic" }),
    CommissionLedger.find({ adminId: req.user.id }).sort({ month: -1 }).limit(24),
  ]);

  res.json({
    referralCode: admin.referralCode || null,
    referralLink: admin.referralCode ? `/signup?ref=${encodeURIComponent(admin.referralCode)}` : null,
    referralClicks: admin.referralClicks || 0,
    referralSignups: referralClients,
    organicClients,
    totalAssignedClients: referralClients + organicClients,
    commissionRates: admin.commissionRates || { referralPercent: 0, organicPercent: 0 },
    ledger,
  });
});
