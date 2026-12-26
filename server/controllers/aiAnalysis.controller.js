import ClientTrade from "../models/ClientTrade.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { analyzeTradesWithAI } from "../services/aiAnalysis.service.js";
import { round2, startOfDay, endOfDay } from "../utils/calc.js";

export const analyzeMyTrades = asyncHandler(async (req, res) => {
  const { from, to, limit = 200 } = req.body || {};
  const q = { user: req.user.id };
  if (from || to) {
    q.tradeDate = {};
    if (from) q.tradeDate.$gte = startOfDay(new Date(from));
    if (to) q.tradeDate.$lte = endOfDay(new Date(to));
  }
  const trades = await ClientTrade.find(q).sort({ tradeDate: -1 }).limit(Math.min(500, Math.max(5, Number(limit) || 200))).lean();

  if (trades.length < 5) {
    return res.status(400).json({ message: "At least 5 trades are needed for reliable AI analysis.", code: "NOT_ENOUGH_DATA" });
  }

  const summary = trades.reduce((acc, t) => {
    acc.totalTrades += 1;
    const pnl = Number(t.netPnl || 0);
    acc.netPnl += pnl;
    if (pnl > 0) { acc.grossProfit += pnl; acc.wins += 1; }
    else if (pnl < 0) { acc.grossLoss += Math.abs(pnl); acc.losses += 1; }
    else { acc.breakeven += 1; }
    return acc;
  }, { totalTrades: 0, wins: 0, losses: 0, breakeven: 0, netPnl: 0, grossProfit: 0, grossLoss: 0 });
  summary.netPnl = round2(summary.netPnl);
  summary.grossProfit = round2(summary.grossProfit);
  summary.grossLoss = round2(summary.grossLoss);
  summary.winRate = summary.totalTrades ? round2((summary.wins / summary.totalTrades) * 100) : 0;

  const payload = {
    userId: req.user.id,
    from: from || null,
    to: to || null,
    summary,
    trades: trades.map((t) => ({
      id: t._id,
      tradeDate: t.tradeDate,
      instrument: t.instrument,
      indexName: t.indexName,
      tradeType: t.tradeType,
      quantity: t.quantity,
      entryPrice: t.entryPrice,
      exitPrice: t.exitPrice,
      stopLoss: t.stopLoss,
      target: t.target,
      netPnl: t.netPnl,
      grossPnl: t.grossPnl,
      totalCharges: t.totalCharges,
      outcome: t.outcome,
      strategyTag: t.strategyTag || "",
      emotionTag: t.emotionTag || "",
      emotionTags: t.emotionTags || (t.emotionTag ? [t.emotionTag] : []),
      setupQuality: t.setupQuality || "",
      followedStopLoss: t.followedStopLoss,
      followedPlan: t.followedPlan,
      notes: t.notes || "",
    })),
  };

  const result = await analyzeTradesWithAI(payload);
  if (result?.error === "NOT_ENOUGH_DATA") throw new ApiError(400, result.message);
  res.json({ analysis: result, meta: { tradesAnalyzed: trades.length, from: from || null, to: to || null } });
});
