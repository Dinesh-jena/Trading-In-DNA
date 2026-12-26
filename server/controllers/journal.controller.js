import mongoose from "mongoose";
import ClientTrade from "../models/ClientTrade.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { calculateTradeMetrics } from "../services/pnl.service.js";
import { generateTradeFeedback } from "../services/feedback.service.js";
import { computeHabitSummary } from "../services/habit.service.js";
import { createHabitHighlightNotification } from "../services/notification.service.js";
import { startOfDay, endOfDay, round2, toNum } from "../utils/calc.js";

function parseTradePayload(body) {
  const payload = {
    tradeDate: body.tradeDate ? new Date(body.tradeDate) : null,
    instrument: body.instrument?.toString().trim(),
    indexName: body.indexName || "NIFTY",
    segment: body.segment || "F&O",
    tradeType: body.tradeType,
    lots: toNum(body.lots, 0),
    quantity: toNum(body.quantity),
    entryPrice: toNum(body.entryPrice),
    exitPrice: toNum(body.exitPrice),
    stopLoss: body.stopLoss === "" || body.stopLoss === null || body.stopLoss === undefined ? null : toNum(body.stopLoss),
    target: body.target === "" || body.target === null || body.target === undefined ? null : toNum(body.target),
    chargesMode: body.chargesMode === "AUTO" ? "AUTO" : "MANUAL",
    brokerage: toNum(body.brokerage),
    stt: toNum(body.stt),
    exchangeCharges: toNum(body.exchangeCharges),
    gst: toNum(body.gst),
    sebiCharges: toNum(body.sebiCharges),
    stampDuty: toNum(body.stampDuty),
    totalCharges: body.totalCharges,
    strategyTag: body.strategyTag?.toString().trim() || "",
    emotionTag: body.emotionTag || "",
    emotionTags: Array.isArray(body.emotionTags)
      ? body.emotionTags.map((t) => String(t)).filter(Boolean)
      : (body.emotionTag ? [String(body.emotionTag)] : []),
    setupQuality: body.setupQuality || "",
    followedStopLoss: typeof body.followedStopLoss === "boolean" ? body.followedStopLoss : null,
    followedPlan: typeof body.followedPlan === "boolean" ? body.followedPlan : null,
    notes: body.notes?.toString().trim() || "",
    screenshotUrl: body.screenshotUrl?.toString().trim() || "",
  };
  return payload;
}

function validateTradePayload(p) {
  if (!p.tradeDate || Number.isNaN(p.tradeDate.getTime())) throw new ApiError(400, "Valid tradeDate is required");
  if (!p.instrument) throw new ApiError(400, "Instrument is required");
  if (!["BUY", "SELL"].includes(p.tradeType)) throw new ApiError(400, "tradeType must be BUY or SELL");
  if (!(p.quantity > 0)) throw new ApiError(400, "Quantity must be greater than 0");
  if (!(p.entryPrice >= 0) || !(p.exitPrice >= 0)) throw new ApiError(400, "Entry/Exit price must be valid");
}

async function maybeNotifyHabitHighlight(userId) {
  try {
    const data = await computeHabitSummary(userId);
    if (data?.highlight) await createHabitHighlightNotification(userId, data.highlight);
  } catch (e) {
    console.error("Habit highlight notification failed:", e.message);
  }
}

export const createTrade = asyncHandler(async (req, res) => {
  const payload = parseTradePayload(req.body);
  validateTradePayload(payload);
  const metrics = calculateTradeMetrics(payload);

  const trade = await ClientTrade.create({
    ...payload,
    ...metrics,
    user: req.user.id,
  });

  // Generate feedback (non-blocking failure shouldn't break trade save)
  try {
    const io = req.app.get("io");
    await generateTradeFeedback({ trade, io });
  } catch (e) {
    console.error("Feedback generation failed:", e.message);
  }
  await maybeNotifyHabitHighlight(req.user.id);

  const fresh = await ClientTrade.findById(trade._id);
  res.status(201).json({ trade: fresh });
});

export const listTrades = asyncHandler(async (req, res) => {
  const { from, to, outcome, indexName, page = 1, limit = 20 } = req.query;
  const q = { user: req.user.id };
  if (from || to) {
    q.tradeDate = {};
    if (from) q.tradeDate.$gte = startOfDay(new Date(from));
    if (to) q.tradeDate.$lte = endOfDay(new Date(to));
  }
  if (outcome) q.outcome = outcome;
  if (indexName) q.indexName = indexName;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [items, total] = await Promise.all([
    ClientTrade.find(q).sort({ tradeDate: -1, createdAt: -1 }).skip(skip).limit(limitNum),
    ClientTrade.countDocuments(q),
  ]);

  res.json({ items, total, page: pageNum, pages: Math.ceil(total / limitNum) });
});

export const getTrade = asyncHandler(async (req, res) => {
  const trade = await ClientTrade.findOne({ _id: req.params.id, user: req.user.id });
  if (!trade) throw new ApiError(404, "Trade not found");
  res.json({ trade });
});

export const updateTrade = asyncHandler(async (req, res) => {
  const existing = await ClientTrade.findOne({ _id: req.params.id, user: req.user.id });
  if (!existing) throw new ApiError(404, "Trade not found");

  const payload = parseTradePayload({ ...existing.toObject(), ...req.body });
  validateTradePayload(payload);
  const metrics = calculateTradeMetrics(payload);

  Object.assign(existing, payload, metrics, { feedbackGenerated: false });
  await existing.save();

  try {
    const io = req.app.get("io");
    await generateTradeFeedback({ trade: existing, io });
  } catch (e) {
    console.error("Feedback generation failed:", e.message);
  }
  await maybeNotifyHabitHighlight(req.user.id);

  res.json({ trade: existing });
});

export const deleteTrade = asyncHandler(async (req, res) => {
  const trade = await ClientTrade.findOneAndDelete({ _id: req.params.id, user: req.user.id });
  if (!trade) throw new ApiError(404, "Trade not found");
  res.json({ success: true });
});

export const getJournalSummary = asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  const match = { user: new mongoose.Types.ObjectId(req.user.id) };

  if (from || to) {
    match.tradeDate = {};
    if (from) match.tradeDate.$gte = startOfDay(new Date(from));
    if (to) match.tradeDate.$lte = endOfDay(new Date(to));
  }

  const agg = await ClientTrade.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        totalTrades: { $sum: 1 },
        wins: { $sum: { $cond: [{ $eq: ["$outcome", "WIN"] }, 1, 0] } },
        losses: { $sum: { $cond: [{ $eq: ["$outcome", "LOSS"] }, 1, 0] } },
        breakeven: { $sum: { $cond: [{ $eq: ["$outcome", "BREAKEVEN"] }, 1, 0] } },
        grossPnl: { $sum: "$grossPnl" },
        netPnl: { $sum: "$netPnl" },
        totalCharges: { $sum: "$totalCharges" },
        avgRR: { $avg: "$riskRewardRatio" },
        totalPoints: { $sum: "$pointsCaptured" },
        bestTradePnl: { $max: "$netPnl" },
        worstTradePnl: { $min: "$netPnl" },
      },
    },
  ]);

  const s = agg[0] || {
    totalTrades: 0, wins: 0, losses: 0, breakeven: 0,
    grossPnl: 0, netPnl: 0, totalCharges: 0, avgRR: 0, totalPoints: 0,
  };

  const totalTrades = s.totalTrades || 0;
  const summary = {
    totalTrades,
    wins: s.wins || 0,
    losses: s.losses || 0,
    breakeven: s.breakeven || 0,
    winRate: totalTrades ? round2((s.wins / totalTrades) * 100) : 0,
    lossRate: totalTrades ? round2((s.losses / totalTrades) * 100) : 0,
    grossPnl: round2(s.grossPnl || 0),
    netPnl: round2(s.netPnl || 0),
    totalCharges: round2(s.totalCharges || 0),
    avgRiskReward: round2(s.avgRR || 0),
    totalPoints: round2(s.totalPoints || 0),
    bestTradePnl: totalTrades ? round2(s.bestTradePnl || 0) : 0,
    worstTradePnl: totalTrades ? round2(s.worstTradePnl || 0) : 0,
  };

  res.json({ summary });
});

export const getMyHabits = asyncHandler(async (req, res) => {
  const data = await computeHabitSummary(req.user.id);
  if (data?.highlight) {
    try { await createHabitHighlightNotification(req.user.id, data.highlight); } catch (e) { console.error("Habit highlight notify failed:", e.message); }
  }
  res.json(data);
});