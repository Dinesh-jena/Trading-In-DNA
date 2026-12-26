import { round2, toNum } from "../utils/calc.js";

/**
 * Calculate Nifty F&O option points when a signal is closed.
 * BUY:  profit when exit > entry
 * SELL: profit when entry > exit
 */
export function calculateSignalClose({ action, entryPrice, exitPrice }) {
  const entry = toNum(entryPrice);
  const exit = toNum(exitPrice);
  const points = action === "SELL" ? round2(entry - exit) : round2(exit - entry);

  let resultType = "BREAKEVEN";
  if (points > 0) resultType = "WIN";
  else if (points < 0) resultType = "LOSS";

  return {
    points,
    winPoints: points > 0 ? points : 0,
    lossPoints: points < 0 ? Math.abs(points) : 0,
    resultType,
  };
}

export function computeSignalPerformance(signals) {
  const completed = signals.filter((s) => s.status !== "ACTIVE");
  const total = completed.length;
  const wins = completed.filter((s) => s.resultType === "WIN").length;
  const losses = completed.filter((s) => s.resultType === "LOSS").length;
  const breakeven = completed.filter((s) => s.resultType === "BREAKEVEN").length;
  const totalWinPoints = round2(completed.reduce((sum, s) => sum + (Number(s.winPoints) || 0), 0));
  const totalLossPoints = round2(completed.reduce((sum, s) => sum + (Number(s.lossPoints) || 0), 0));
  const netPoints = round2(totalWinPoints - totalLossPoints);

  return {
    totalTrades: total,
    wins,
    losses,
    breakeven,
    winRate: total ? round2((wins / total) * 100) : 0,
    lossRate: total ? round2((losses / total) * 100) : 0,
    totalWinPoints,
    totalLossPoints,
    netPoints,
  };
}