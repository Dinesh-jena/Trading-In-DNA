import ClientTrade from "../models/ClientTrade.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import { startOfDay, endOfDay, round2 } from "../utils/calc.js";

/**
 * Analyze a saved trade and emit in-app feedback notifications.
 * Returns created notification docs.
 */
export async function generateTradeFeedback({ trade, io }) {
  const user = await User.findById(trade.user).select("name tradingProfile");
  if (!user) return [];

  const dayStart = startOfDay(trade.tradeDate);
  const dayEnd = endOfDay(trade.tradeDate);

  const todaysTrades = await ClientTrade.find({
    user: trade.user,
    tradeDate: { $gte: dayStart, $lte: dayEnd },
  }).select("netPnl emotionTag emotionTags followedStopLoss");

  const tradesTodayCount = todaysTrades.length;
  const dayNetPnl = round2(todaysTrades.reduce((s, t) => s + (t.netPnl || 0), 0));

  const maxTrades = user.tradingProfile?.dailyMaxTrades || 0;
  const maxLoss = user.tradingProfile?.dailyMaxLoss || 0;

  const positives = [];
  const warnings = [];

  const tags = Array.isArray(trade.emotionTags) && trade.emotionTags.length ? trade.emotionTags : (trade.emotionTag ? [trade.emotionTag] : []);
  const hasTag = (tag) => tags.includes(tag);

  // --- Positive rules ---
  if (trade.followedStopLoss === true) {
    positives.push("Stop-loss discipline follow kiya. Yeh professional habit hai.");
  }
  if (trade.riskRewardRatio >= 2) {
    positives.push(`Risk-Reward ${trade.riskRewardRatio}R strong raha. Good trade management.`);
  }
  if (trade.outcome === "WIN" && hasTag("RULE_FOLLOWED")) {
    positives.push("Rule-based execution ke saath winning trade. Consistency banao.");
  }
  if (maxLoss > 0 && dayNetPnl > -Math.abs(maxLoss)) {
    // stayed within daily loss limit (neutral-positive) - mention only when near/managed
  }
  if (positives.length === 0 && trade.outcome === "WIN") {
    positives.push("Winning trade logged. Ab isko process ke saath repeat karo.");
  }

  // --- Warning rules ---
  if (trade.followedStopLoss === false || (trade.stopLoss === null && trade.outcome === "LOSS")) {
    warnings.push("Stop-loss missing/ignore hua. Har trade mein predefined SL zaroor rakho.");
  }
  if (maxTrades > 0 && tradesTodayCount > maxTrades) {
    warnings.push(`Daily trade limit cross ho gayi (${tradesTodayCount}/${maxTrades}). Overtrading se bacho.`);
  }
  if (maxLoss > 0 && dayNetPnl <= -Math.abs(maxLoss)) {
    warnings.push(`Daily max loss limit hit ho gayi (Net P&L: ${dayNetPnl}). Aaj trading stop karna better hai.`);
  }
  if (hasTag("FOMO")) {
    warnings.push("FOMO tag detect hua. Setup confirm hone se pehle entry mat lo.");
  }
  if (hasTag("REVENGE_TRADE")) {
    warnings.push("Revenge trade detect hua. Loss ke baad break lo aur plan reset karo.");
  }
  if (hasTag("OVERTRADING")) {
    warnings.push("Overtrading tag detect hua. Quality setups par focus rakho, quantity par nahi.");
  }
  if (trade.riskRewardRatio > 0 && trade.riskRewardRatio < 1) {
    warnings.push(`Risk-Reward ${trade.riskRewardRatio}R weak hai. Minimum 1:1.5 ya 1:2 target rakho.`);
  }

  const notifications = [];

  if (positives.length > 0) {
    notifications.push({
      user: trade.user,
      audience: "USER",
      type: "TRADE_FEEDBACK_GOOD",
      title: "Good trade discipline",
      message: positives[0],
      meta: { tradeId: trade._id, link: "/client/journal", severity: "success" },
    });
  }

  for (const msg of warnings.slice(0, 2)) {
    notifications.push({
      user: trade.user,
      audience: "USER",
      type: "TRADE_FEEDBACK_WARNING",
      title: "Trading improvement alert",
      message: msg,
      meta: { tradeId: trade._id, link: "/client/journal", severity: "warning" },
    });
  }

  if (!notifications.length) return [];

  const created = await Notification.insertMany(notifications);
  await ClientTrade.updateOne({ _id: trade._id }, { $set: { feedbackGenerated: true } });

  if (io) {
    for (const n of created) {
      io.to(`user:${trade.user.toString()}`).emit("client_feedback_alert", {
        notification: n,
      });
    }
  }

  return created;
}