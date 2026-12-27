const IST_TZ = "Asia/Kolkata";

function toIstDateKey(tsSec) {
  const d = new Date(tsSec * 1000);
  // en-CA gives YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function toNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function round2(n) {
  return Number(Number(n).toFixed(2));
}

function pct(start, end) {
  if (!Number.isFinite(start) || start === 0 || !Number.isFinite(end)) return 0;
  return ((end - start) / start) * 100;
}

function buildResult({ label, startPrice, endPrice, periodHigh, periodLow, candlesUsed }) {
  const start = toNum(startPrice);
  const end = toNum(endPrice);
  const change = start != null && end != null ? end - start : 0;
  const changePct = start != null && end != null ? pct(start, end) : 0;
  return {
    label,
    startPrice: start ?? 0,
    endPrice: end ?? 0,
    change: round2(change),
    changePercent: round2(changePct),
    isPositive: change >= 0,
    periodHigh: round2(toNum(periodHigh) ?? 0),
    periodLow: round2(toNum(periodLow) ?? 0),
    candlesUsed: candlesUsed || 0,
  };
}

function emptyResult(label = "Change") {
  return buildResult({ label, startPrice: 0, endPrice: 0, periodHigh: 0, periodLow: 0, candlesUsed: 0 });
}

function statsFromCandles(candles, label) {
  if (!Array.isArray(candles) || candles.length === 0) return emptyResult(label);
  const first = candles[0];
  const last = candles[candles.length - 1];
  let high = -Infinity;
  let low = Infinity;
  for (const c of candles) {
    const h = toNum(c.high);
    const l = toNum(c.low);
    if (h != null) high = Math.max(high, h);
    if (l != null) low = Math.min(low, l);
  }
  if (!Number.isFinite(high)) high = toNum(last.close) ?? 0;
  if (!Number.isFinite(low)) low = toNum(last.close) ?? 0;
  return buildResult({
    label,
    startPrice: toNum(first.open),
    endPrice: toNum(last.close),
    periodHigh: high,
    periodLow: low,
    candlesUsed: candles.length,
  });
}

function uniqueTradingDays(candles) {
  const days = [];
  const seen = new Set();
  for (const c of candles) {
    const key = toIstDateKey(c.time);
    if (!seen.has(key)) {
      seen.add(key);
      days.push(key);
    }
  }
  return days;
}

function filterLastTradingSessions(candles, sessionCount) {
  if (!candles.length) return [];
  const days = uniqueTradingDays(candles);
  const allowed = new Set(days.slice(-sessionCount));
  return candles.filter((c) => allowed.has(toIstDateKey(c.time)));
}

function filterCurrentMonthTradingDays(candles) {
  if (!candles.length) return [];
  const last = candles[candles.length - 1];
  const lastKey = toIstDateKey(last.time); // YYYY-MM-DD
  const monthPrefix = lastKey.slice(0, 7);
  const monthCandles = candles.filter((c) => toIstDateKey(c.time).startsWith(monthPrefix));
  return monthCandles.length ? monthCandles : candles;
}

/**
 * Calculates timeframe performance stats from OHLC candles.
 *
 * @param {Array<{time:number,open:number,high:number,low:number,close:number}>} candles
 * @param {string} timeframe - one of 1m,5m,15m,30m,1h,1d,1w,1M
 * @param {number|null} livePrice - optional latest LTP to use as ending price
 */
export function calculateTimeframeStats(candles, timeframe, livePrice = null) {
  const tf = String(timeframe || "1d");
  const labelMap = {
    "1m": "1m Change",
    "5m": "5m Change",
    "15m": "15m Change",
    "30m": "30m Change",
    "1h": "1H Change",
    "1d": "1D Change",
    "1w": "1W Change",
    "1M": "1M Change",
  };
  const label = labelMap[tf] || `${tf} Change`;

  if (!Array.isArray(candles) || candles.length === 0) return emptyResult(label);

  const sorted = [...candles].sort((a, b) => a.time - b.time);
  const last = sorted[sorted.length - 1];
  const lastTs = Number(last.time);
  let windowCandles = sorted;

  // Intraday rolling windows anchored to latest candle/live timestamp
  const minutesMap = { "1m": 1, "5m": 5, "15m": 15, "30m": 30 };
  if (minutesMap[tf]) {
    const cutoff = lastTs - minutesMap[tf] * 60;
    windowCandles = sorted.filter((c) => Number(c.time) >= cutoff);
  } else if (tf === "1h") {
    const cutoff = lastTs - 60 * 60;
    windowCandles = sorted.filter((c) => Number(c.time) >= cutoff);
  } else if (tf === "1d") {
    // Today's trading day (IST) based on latest candle; fallback to last day.
    const lastDay = toIstDateKey(lastTs);
    windowCandles = sorted.filter((c) => toIstDateKey(c.time) === lastDay);
  } else if (tf === "1w") {
    // Last 5 trading sessions
    windowCandles = filterLastTradingSessions(sorted, 5);
  } else if (tf === "1M") {
    // Prefer current month trading days; if too few candles, fallback to last 22 sessions.
    const monthCandles = filterCurrentMonthTradingDays(sorted);
    const monthDays = uniqueTradingDays(monthCandles);
    windowCandles = monthDays.length >= 2 ? monthCandles : filterLastTradingSessions(sorted, 22);
  } else {
    windowCandles = sorted;
  }

  if (!windowCandles.length) windowCandles = [last];

  const stats = statsFromCandles(windowCandles, label);

  // Use live LTP as ending price when available (real-time header update).
  const live = toNum(livePrice);
  if (live != null && stats.candlesUsed > 0) {
    const start = stats.startPrice;
    stats.endPrice = round2(live);
    stats.change = round2(live - start);
    stats.changePercent = round2(pct(start, live));
    stats.isPositive = stats.change >= 0;
    if (live > stats.periodHigh) stats.periodHigh = round2(live);
    if (live < stats.periodLow || stats.periodLow === 0) stats.periodLow = round2(live);
  }

  return stats;
}

export default calculateTimeframeStats;
