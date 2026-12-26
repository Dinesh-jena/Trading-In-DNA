import ClientTrade from "../models/ClientTrade.js";
import HabitRule from "../models/HabitRule.js";
import { round2 } from "../utils/calc.js";

function pct(part, total) {
  if (!total) return 0;
  return round2((part / total) * 100);
}

export async function computeHabitSummary(userId) {
  const trades = await ClientTrade.find({ user: userId }).sort({ tradeDate: -1 }).lean();
  const total = trades.length;

  const hasTag = (t, tag) => {
    const tags = Array.isArray(t.emotionTags) && t.emotionTags.length ? t.emotionTags : (t.emotionTag ? [t.emotionTag] : []);
    return tags.includes(tag);
  };
  const wins = trades.filter((t) => t.outcome === "WIN").length;
  const losses = trades.filter((t) => t.outcome === "LOSS").length;
  const slFollowed = trades.filter((t) => t.followedStopLoss === true).length;
  const slTracked = trades.filter((t) => t.followedStopLoss !== null).length;
  const ruleFollowed = trades.filter((t) => hasTag(t, "RULE_FOLLOWED")).length;
  const revenge = trades.filter((t) => hasTag(t, "REVENGE_TRADE")).length;
  const fomo = trades.filter((t) => hasTag(t, "FOMO")).length;
  const overtrading = trades.filter((t) => hasTag(t, "OVERTRADING")).length;
  const avgRR = total ? round2(trades.reduce((s, t) => s + (t.riskRewardRatio || 0), 0) / total) : 0;
  const netPnl = round2(trades.reduce((s, t) => s + (t.netPnl || 0), 0));

  // Daily overtrading count (days with > 5 trades by default; rules can override on UI)
  const byDay = new Map();
  for (const t of trades) {
    const k = new Date(t.tradeDate).toISOString().slice(0, 10);
    byDay.set(k, (byDay.get(k) || 0) + 1);
  }
  const overtradeDays = Array.from(byDay.values()).filter((c) => c > 5).length;

  const metrics = {
    totalTrades: total,
    wins,
    losses,
    winRate: pct(wins, total),
    lossRate: pct(losses, total),
    netPnl,
    avgRiskReward: avgRR,
    stopLossDisciplinePct: pct(slFollowed, slTracked || 0),
    ruleFollowedPct: pct(ruleFollowed, total),
    revengeCount: revenge,
    fomoCount: fomo,
    overtradingTagCount: overtrading,
    overtradeDays,
  };

  // Build good/bad habit cards (rule-aware but with sensible defaults)
  const rules = await HabitRule.find({ isActive: true }).lean();
  const goodHabits = [];
  const badHabits = [];

  const defaults = [
    { key: "STOP_LOSS_DISCIPLINE", label: "Stop-Loss Discipline", category: "GOOD", metric: metrics.stopLossDisciplinePct, format: "pct", goodWhen: (v) => v >= 70, tip: "Har trade mein SL fix rakho." },
    { key: "RISK_REWARD_CONSISTENCY", label: "Risk-Reward Consistency", category: "GOOD", metric: metrics.avgRiskReward, format: "rr", goodWhen: (v) => v >= 1.5, tip: "Minimum 1:1.5 RR aim karo." },
    { key: "RULE_FOLLOWED_RATE", label: "Rule-Followed Trades", category: "GOOD", metric: metrics.ruleFollowedPct, format: "pct", goodWhen: (v) => v >= 60, tip: "Plan ke saath execute karo." },
    { key: "OVERTRADING", label: "Overtrading", category: "BAD", metric: Math.max(metrics.overtradeDays, metrics.overtradingTagCount), format: "count", badWhen: (v) => v > 0, tip: "Daily trade limit set karo." },
    { key: "REVENGE_TRADING", label: "Revenge Trading", category: "BAD", metric: metrics.revengeCount, format: "count", badWhen: (v) => v > 0, tip: "Loss ke baad break lo." },
    { key: "FOMO_ENTRY", label: "FOMO Entries", category: "BAD", metric: metrics.fomoCount, format: "count", badWhen: (v) => v > 0, tip: "Confirmation ke bina entry mat lo." },
  ];

  for (const d of defaults) {
    const rule = rules.find((r) => r.key === d.key);
    const label = rule?.label || d.label;
    const suggestion = rule?.suggestion || d.tip;
    const item = {
      key: d.key,
      label,
      value: d.metric,
      format: d.format,
      suggestion,
    };
    if (d.category === "GOOD") {
      item.status = d.goodWhen(d.metric) ? "strong" : "needs_work";
      goodHabits.push(item);
    } else {
      item.status = d.badWhen(d.metric) ? "issue" : "ok";
      badHabits.push(item);
    }
  }

  // Top repeated mistakes from tags
  const mistakeCounts = [
    { key: "FOMO", label: "FOMO", count: metrics.fomoCount },
    { key: "REVENGE_TRADE", label: "Revenge Trade", count: metrics.revengeCount },
    { key: "OVERTRADING", label: "Overtrading", count: metrics.overtradingTagCount },
  ].filter((m) => m.count > 0).sort((a, b) => b.count - a.count);

  const badIssues = badHabits
    .filter((h) => h.status === "issue")
    .map((h) => ({ ...h, impact: Number(h.value || 0) }))
    .sort((a, b) => b.impact - a.impact);

  const highlight = mistakeCounts[0]
    ? {
        key: mistakeCounts[0].key,
        label: mistakeCounts[0].label,
        count: mistakeCounts[0].count,
        message: `${mistakeCounts[0].label} sabse zyada repeat ho raha hai (${mistakeCounts[0].count} times). Isko control karo.`,
      }
    : badIssues[0]
      ? {
          key: badIssues[0].key,
          label: badIssues[0].label,
          count: badIssues[0].value,
          message: `${badIssues[0].label} par dhyan do. ${badIssues[0].suggestion}`,
        }
      : null;

  return { metrics, goodHabits, badHabits, topMistakes: mistakeCounts, highlight };
}