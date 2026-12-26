import { round2, toNum } from "../utils/calc.js";

/**
 * Calculate trade P&L server-side (source of truth).
 * Supports BUY/SELL, manual or auto(total) charges.
 */
export function calculateTradeMetrics(input) {
  const tradeType = input.tradeType === "SELL" ? "SELL" : "BUY";
  const entryPrice = toNum(input.entryPrice);
  const exitPrice = toNum(input.exitPrice);
  const quantity = Math.max(0, toNum(input.quantity));
  const stopLoss = input.stopLoss === "" || input.stopLoss === null || input.stopLoss === undefined ? null : toNum(input.stopLoss);
  const target = input.target === "" || input.target === null || input.target === undefined ? null : toNum(input.target);

  const brokerage = Math.max(0, toNum(input.brokerage));
  const stt = Math.max(0, toNum(input.stt));
  const exchangeCharges = Math.max(0, toNum(input.exchangeCharges));
  const gst = Math.max(0, toNum(input.gst));
  const sebiCharges = Math.max(0, toNum(input.sebiCharges));
  const stampDuty = Math.max(0, toNum(input.stampDuty));

  const chargesSum = brokerage + stt + exchangeCharges + gst + sebiCharges + stampDuty;
  const totalCharges = input.chargesMode === "MANUAL" && input.totalCharges !== undefined && input.totalCharges !== ""
    ? Math.max(0, toNum(input.totalCharges))
    : round2(chargesSum);

  const direction = tradeType === "BUY" ? 1 : -1;
  const pointsCaptured = round2((exitPrice - entryPrice) * direction);
  const grossPnl = round2(pointsCaptured * quantity);
  const netPnl = round2(grossPnl - totalCharges);
  const grossBase = entryPrice * quantity;
  const pnlPercent = grossBase > 0 ? round2((netPnl / grossBase) * 100) : 0;

  let riskRewardRatio = 0;
  if (stopLoss !== null && stopLoss !== entryPrice) {
    const risk = Math.abs(entryPrice - stopLoss);
    const reward = Math.abs(exitPrice - entryPrice);
    if (risk > 0) riskRewardRatio = round2(reward / risk);
  } else if (target !== null && stopLoss !== null && Math.abs(entryPrice - stopLoss) > 0) {
    // fallback planned RR
    riskRewardRatio = round2(Math.abs(target - entryPrice) / Math.abs(entryPrice - stopLoss));
  }

  let outcome = "BREAKEVEN";
  if (netPnl > 0) outcome = "WIN";
  else if (netPnl < 0) outcome = "LOSS";

  return {
    totalCharges,
    grossPnl,
    netPnl,
    pnlPercent,
    riskRewardRatio,
    pointsCaptured,
    outcome,
  };
}