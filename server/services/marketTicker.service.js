/**
 * Market ticker service (provider-agnostic).
 *
 * Modes (MARKET_TICKER_MODE):
 * - nse: NSE India direct public API (session cookie + browser headers), ~1 min
 *   exchange snapshot with exact NSE timestamp (IST). Falls back to Yahoo if blocked.
 * - yahoo / live (default): real NSE/BSE index & stock quotes via Yahoo Finance public
 *   chart endpoint (no API key). NSE index feed is typically ~15 min delayed.
 * - mock: simulated prices for offline/demo use.
 * - provider: hook for broker WebSocket / paid market-data API (Angel One, Dhan,
 *   Upstox, Zerodha, Twelve Data). Implement fetchFromProvider() with the same shape.
 *
 * Every provider returns:
 * { mode, source, marketStatus, updatedAt, stale?, items: [
 *     { key, label, price, change, changePercent, isPositive, open, high, low, timestamp }
 * ]}
 */

const YAHOO_BASE = "https://query1.finance.yahoo.com/v8/finance/chart/";
const YAHOO_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36",
  Accept: "application/json",
};

const INDEX_SYMBOLS = [
  { key: "NIFTY", label: "NIFTY 50", yahoo: "^NSEI" },
  { key: "BANKNIFTY", label: "BANK NIFTY", yahoo: "^NSEBANK" },
  { key: "SENSEX", label: "SENSEX", yahoo: "^BSESN" },
  { key: "FINNIFTY", label: "FIN NIFTY", yahoo: "NIFTY_FIN_SERVICE.NS" },
  { key: "INDIAVIX", label: "INDIA VIX", yahoo: "^INDIAVIX" },
];

const MOCK_BASES = [
  { key: "NIFTY", label: "NIFTY 50", base: 22450 },
  { key: "BANKNIFTY", label: "BANK NIFTY", base: 47850 },
  { key: "SENSEX", label: "SENSEX", base: 73950 },
  { key: "FINNIFTY", label: "FIN NIFTY", base: 21200 },
  { key: "INDIAVIX", label: "INDIA VIX", base: 13.2 },
];

const NSE_BASE = "https://www.nseindia.com";
const NSE_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const NSE_BASE_HEADERS = {
  "User-Agent": NSE_UA,
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "Accept-Encoding": "gzip, deflate, br",
  "Upgrade-Insecure-Requests": "1",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
};

// NSE allIndices names -> internal keys
const NSE_INDEX_MAP = {
  "NIFTY 50": "NIFTY",
  "NIFTY BANK": "BANKNIFTY",
  "NIFTY FIN SERVICE": "FINNIFTY",
  "INDIA VIX": "INDIAVIX",
  SENSEX: "SENSEX",
};

// NSE chart-databyindex symbols -> internal keys
const NSE_CHART_MAP = {
  NIFTY: "NIFTY50",
  BANKNIFTY: "NIFTYBANK",
  FINNIFTY: "NIFTY_FIN_SERVICE",
  INDIAVIX: "INDIA VIX",
};

import {
  UPSTOX_INSTRUMENTS,
  getUpstoxSnapshot,
  getUpstoxCandles,
  startUpstoxFeed,
  stopUpstoxFeed,
} from "./upstoxProvider.service.js";
import {
  ANGELONE_INSTRUMENTS,
  isAngelOneConfigured,
  getAngelOneSnapshot,
  getAngelOneCandles,
  startAngelOneFeed,
  stopAngelOneFeed,
} from "./angelOneProvider.service.js";

/** Choose broker feed when MARKET_TICKER_MODE=provider. */
function getProviderName() {
  const explicit = (process.env.MARKET_PROVIDER || "").toLowerCase();
  if (explicit === "angelone" || explicit === "angel_one" || explicit === "upstox") {
    return explicit === "upstox" ? "upstox" : "angelone";
  }
  // Auto-detect: Angel One credentials present -> Angel One, otherwise Upstox.
  return isAngelOneConfigured() ? "angelone" : "upstox";
}

let lastSnapshot = null;
let lastGoodSnapshot = null;
let lastError = null;
let nseCookie = { value: "", expiresAt: 0 };
let nseSessionPromise = null;

function round2(n) {
  return Number(Number(n || 0).toFixed(2));
}

/** Parse NSE's "26-Dec-2026 15:29:59" (IST) string into an ISO UTC timestamp. */
function parseNseIstTime(value) {
  if (!value) return null;
  const m = String(value).trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const months = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  const mon = months[m[2].toLowerCase()];
  if (mon === undefined) return null;
  const utcMs = Date.UTC(
    Number(m[3]), mon, Number(m[1]),
    Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0)
  ) - 5.5 * 3600000; // IST = UTC + 05:30
  const d = new Date(utcMs);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Get (and cache) the NSE session cookie required for /api/* calls. */
async function getNseCookie(force = false) {
  if (!force && nseCookie.value && Date.now() < nseCookie.expiresAt) return nseCookie.value;
  if (nseSessionPromise) return nseSessionPromise;

  nseSessionPromise = (async () => {
    const res = await fetch(`${NSE_BASE}/`, {
      headers: NSE_BASE_HEADERS,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`NSE session HTTP ${res.status}`);
    const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    const cookie = raw.map((c) => String(c).split(";")[0]).filter(Boolean).join("; ");
    if (!cookie) throw new Error("NSE session cookie missing");
    nseCookie = { value: cookie, expiresAt: Date.now() + 4 * 60 * 1000 };
    return cookie;
  })().finally(() => {
    nseSessionPromise = null;
  });

  return nseSessionPromise;
}

async function nseApiGet(path, { timeoutMs = 7000, retry = true } = {}) {
  const cookie = await getNseCookie();
  const headers = {
    "User-Agent": NSE_UA,
    Accept: "*/*",
    "Accept-Language": "en-US,en;q=0.9",
    Referer: `${NSE_BASE}/`,
    Origin: NSE_BASE,
    Cookie: cookie,
    "x-requested-with": "XMLHttpRequest",
    "Sec-Fetch-Dest": "empty",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Site": "same-origin",
  };
  const res = await fetch(`${NSE_BASE}${path}`, {
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (res.status === 401 || res.status === 403) {
    if (retry) {
      await getNseCookie(true);
      return nseApiGet(path, { timeoutMs, retry: false });
    }
    throw new Error(`NSE API HTTP ${res.status} (bot protection)`);
  }
  if (!res.ok) throw new Error(`NSE API HTTP ${res.status}`);
  return res.json();
}

export function getMarketStatus() {
  // IST window (09:15-15:30 Mon-Fri) approximation without tz lib
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const ist = new Date(utc + 5.5 * 3600000);
  const day = ist.getDay(); // 0 Sun ... 6 Sat
  const mins = ist.getHours() * 60 + ist.getMinutes();
  const openMins = 9 * 60 + 15;
  const closeMins = 15 * 60 + 30;
  const isWeekday = day >= 1 && day <= 5;
  return isWeekday && mins >= openMins && mins <= closeMins ? "OPEN" : "CLOSED";
}

function jitter(base, pct = 0.0015) {
  const delta = base * pct * (Math.random() - 0.5) * 2;
  return base + delta;
}

function buildMockSnapshot() {
  const prevMap = new Map((lastSnapshot?.items || []).map((i) => [i.key, i]));
  const items = MOCK_BASES.map((idx) => {
    const prev = prevMap.get(idx.key);
    const price = jitter(prev?.price || idx.base, idx.key === "INDIAVIX" ? 0.02 : 0.0012);
    const open = prev?.open || idx.base;
    const change = price - open;
    const changePercent = open ? (change / open) * 100 : 0;
    return {
      key: idx.key,
      label: idx.label,
      yahoo: null,
      price: round2(price),
      change: round2(change),
      changePercent: round2(changePercent),
      isPositive: change >= 0,
      open: round2(open),
      high: round2(Math.max(prev?.high || price, price)),
      low: round2(Math.min(prev?.low || price, price)),
      timestamp: new Date().toISOString(),
    };
  });

  lastSnapshot = {
    mode: "mock",
    source: "Simulated",
    marketStatus: getMarketStatus(),
    updatedAt: new Date().toISOString(),
    items,
  };
  return lastSnapshot;
}

/**
 * Fetch one Yahoo symbol and normalize the meta object.
 * Works for indices (^NSEI, ^NSEBANK, ^BSESN, ^INDIAVIX) and stocks (RELIANCE.NS).
 */
export async function fetchYahooQuote(symbol, { timeoutMs = 5000 } = {}) {
  const safe = String(symbol || "").trim();
  if (!/^[A-Za-z0-9^._=-]{1,40}$/.test(safe)) {
    throw new Error("Invalid symbol");
  }

  const res = await fetch(`${YAHOO_BASE}${encodeURIComponent(safe)}?interval=1d&range=5d`, {
    headers: YAHOO_HEADERS,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Yahoo Finance HTTP ${res.status}`);

  const json = await res.json();
  const meta = json?.chart?.result?.[0]?.meta;
  if (!meta || !Number.isFinite(Number(meta.regularMarketPrice))) {
    throw new Error(`No quote data for ${safe}`);
  }

  const price = Number(meta.regularMarketPrice);
  const prevClose = Number(meta.chartPreviousClose ?? meta.previousClose ?? meta.regularMarketPrice);
  const change = Number.isFinite(Number(meta.regularMarketChange))
    ? Number(meta.regularMarketChange)
    : price - prevClose;
  const changePercent = Number.isFinite(Number(meta.regularMarketChangePercent))
    ? Number(meta.regularMarketChangePercent)
    : prevClose ? (change / prevClose) * 100 : 0;

  return {
    symbol: meta.symbol || safe,
    name: meta.longName || meta.shortName || safe,
    currency: meta.currency || "INR",
    exchange: meta.exchangeName || meta.fullExchangeName || "",
    price: round2(price),
    change: round2(change),
    changePercent: round2(changePercent),
    isPositive: change >= 0,
    open: round2(meta.regularMarketOpen ?? prevClose),
    high: round2(meta.regularMarketDayHigh ?? price),
    low: round2(meta.regularMarketDayLow ?? price),
    previousClose: round2(prevClose),
    marketTime: meta.regularMarketTime
      ? new Date(meta.regularMarketTime * 1000).toISOString()
      : null,
    timestamp: new Date().toISOString(),
  };
}

/** OHLC candles for charting (Yahoo Finance chart API). Supports intraday + long history. */
export async function fetchYahooCandles(symbol, { interval = "1m", range = "1d", timeoutMs = 8000, start } = {}) {
  const safe = String(symbol || "^NSEI").trim();
  if (!/^[A-Za-z0-9^._=-]{1,40}$/.test(safe)) throw new Error("Invalid symbol");
  const allowedIntervals = ["1m", "2m", "5m", "15m", "30m", "60m", "90m", "1d", "1wk", "1mo"];
  const allowedRanges = ["1d", "5d", "7d", "1mo", "3mo", "6mo", "60d", "1y", "2y", "5y", "10y", "15y", "20y", "25y", "ytd", "max"];
  if (!allowedIntervals.includes(interval)) throw new Error("Invalid interval");
  let safeRange = range;
  if (!allowedRanges.includes(safeRange)) throw new Error("Invalid range");
  // Yahoo sometimes downgrades range=max to monthly bars for indices; prefer explicit long range.
  if (safeRange === "max" && (interval === "1d" || interval === "1wk")) safeRange = "25y";
  const startSec = start ? Math.floor(new Date(start).getTime() / 1000) : null;

  const buildUrl = (rangeVal, usePeriod = false) => {
    if (usePeriod && startSec && Number.isFinite(startSec)) {
      const period2 = Math.floor(Date.now() / 1000);
      return `${YAHOO_BASE}${encodeURIComponent(safe)}?interval=${encodeURIComponent(interval)}&period1=${startSec}&period2=${period2}`;
    }
    return `${YAHOO_BASE}${encodeURIComponent(safe)}?interval=${encodeURIComponent(interval)}&range=${encodeURIComponent(rangeVal)}`;
  };

  let res = await fetch(buildUrl(safeRange, Boolean(startSec)), { headers: YAHOO_HEADERS, signal: AbortSignal.timeout(timeoutMs) });
  // Fallback for ranges not accepted by Yahoo for a specific interval.
  if (!res.ok) {
    const fallbacks = { "7d": "5d", "60d": "1mo", "3mo": "1mo" };
    const fb = fallbacks[safeRange];
    if (fb) {
      safeRange = fb;
      res = await fetch(buildUrl(safeRange, false), { headers: YAHOO_HEADERS, signal: AbortSignal.timeout(timeoutMs) });
    } else if (startSec) {
      res = await fetch(buildUrl(safeRange, false), { headers: YAHOO_HEADERS, signal: AbortSignal.timeout(timeoutMs) });
    }
  }
  if (!res.ok) throw new Error(`Yahoo Finance HTTP ${res.status}`);

  const result = jsonOrThrow(await res.json());
  const times = result?.timestamp || [];
  const q = result?.indicators?.quote?.[0] || {};
  const rawCandles = [];

  for (let i = 0; i < times.length; i++) {
    const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i];
    if (![o, h, l, c].every((v) => Number.isFinite(Number(v)))) continue;
    rawCandles.push({
      time: Number(times[i]),
      open: round2(o),
      high: round2(h),
      low: round2(l),
      close: round2(c),
      volume: Number(q.volume?.[i] || 0),
    });
  }

  // Dedupe period candles (Yahoo can return an extra partial bar for the same month/week/day).
  const bucketKey = (ts) => {
    // Use IST for period bucketing to avoid UTC midnight shifting month/day boundaries.
    const ist = new Date(ts * 1000 + 5.5 * 3600000);
    if (interval === "1mo") return `${ist.getUTCFullYear()}-${ist.getUTCMonth()}`;
    if (interval === "1wk") {
      const day = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
      const dow = (day.getUTCDay() + 6) % 7;
      day.setUTCDate(day.getUTCDate() - dow);
      return day.toISOString().slice(0, 10);
    }
    if (interval === "1d") return `${ist.getUTCFullYear()}-${ist.getUTCMonth()}-${ist.getUTCDate()}`;
    return String(ts);
  };

  const merged = new Map();
  for (const c of rawCandles) {
    const key = bucketKey(c.time);
    const prev = merged.get(key);
    if (!prev) {
      merged.set(key, c);
    } else {
      // Keep earlier canonical timestamp, merge OHLC.
      const keepTime = Math.min(prev.time, c.time);
      merged.set(key, {
        time: keepTime,
        open: prev.open,
        high: Math.max(prev.high, c.high),
        low: Math.min(prev.low, c.low),
        close: c.close, // last wins
        volume: Math.max(Number(prev.volume || 0), Number(c.volume || 0)),
      });
    }
  }
  const candles = [...merged.values()].sort((a, b) => a.time - b.time);

  const meta = result?.meta || {};
  const price = Number(meta.regularMarketPrice);
  const prevClose = Number(meta.chartPreviousClose ?? meta.previousClose ?? price);

  return {
    symbol: meta.symbol || safe,
    name: meta.longName || meta.shortName || safe,
    currency: meta.currency || "INR",
    interval,
    range,
    source: `Yahoo Finance (NSE/BSE${String(interval).includes("m") || String(interval).includes("h") ? ", ~15 min delayed" : ", historical"})`,
    marketStatus: getMarketStatus(),
    quote: Number.isFinite(price)
      ? {
          price: round2(price),
          change: round2(Number.isFinite(Number(meta.regularMarketChange)) ? Number(meta.regularMarketChange) : price - prevClose),
          changePercent: round2(Number.isFinite(Number(meta.regularMarketChangePercent)) ? Number(meta.regularMarketChangePercent) : prevClose ? ((price - prevClose) / prevClose) * 100 : 0),
          high: round2(meta.regularMarketDayHigh ?? price),
          low: round2(meta.regularMarketDayLow ?? price),
          previousClose: round2(prevClose),
          marketTime: meta.regularMarketTime
            ? new Date(meta.regularMarketTime * 1000).toISOString()
            : null,
        }
      : null,
    candles,
    updatedAt: new Date().toISOString(),
  };
}

function jsonOrThrow(json) {
  const err = json?.chart?.error;
  if (err) throw new Error(err.description || "Yahoo Finance error");
  return json?.chart?.result?.[0] || null;
}

async function fetchYahooSnapshot() {
  const settled = await Promise.allSettled(
    INDEX_SYMBOLS.map((idx) => fetchYahooQuote(idx.yahoo))
  );

  const items = [];
  settled.forEach((res, i) => {
    if (res.status !== "fulfilled") {
      lastError = `${INDEX_SYMBOLS[i].yahoo}: ${res.reason?.message || "failed"}`;
      return;
    }
    const q = res.value;
    items.push({
      key: INDEX_SYMBOLS[i].key,
      label: INDEX_SYMBOLS[i].label,
      yahoo: INDEX_SYMBOLS[i].yahoo,
      ...q,
    });
  });

  if (!items.length) {
    throw new Error(lastError || "Yahoo Finance unreachable");
  }

  lastError = null;
  lastGoodSnapshot = {
    mode: "yahoo_live",
    source: "Yahoo Finance (NSE/BSE, ~15 min delayed)",
    marketStatus: getMarketStatus(),
    updatedAt: new Date().toISOString(),
    items,
  };
  lastSnapshot = lastGoodSnapshot;
  return lastSnapshot;
}

/** NSE direct ~1-minute index snapshot with exact exchange timestamp (IST). */
async function fetchNseSnapshot() {
  const json = await nseApiGet("/api/allIndices");
  const rows = Array.isArray(json?.data) ? json.data : [];
  const byKey = new Map();

  for (const row of rows) {
    const key = NSE_INDEX_MAP[String(row.index || "").trim().toUpperCase()];
    if (!key || byKey.has(key)) continue;
    const price = Number(row.last);
    const prevClose = Number(row.previousClose);
    if (!Number.isFinite(price)) continue;
    const change = Number.isFinite(Number(row.change)) ? Number(row.change) : price - prevClose;
    const changePercent = Number.isFinite(Number(row.pChange))
      ? Number(row.pChange)
      : prevClose ? (change / prevClose) * 100 : 0;

    byKey.set(key, {
      key,
      label: row.index,
      yahoo: INDEX_SYMBOLS.find((i) => i.key === key)?.yahoo || null,
      price: round2(price),
      change: round2(change),
      changePercent: round2(changePercent),
      isPositive: change >= 0,
      open: round2(row.open ?? prevClose ?? price),
      high: round2(row.high ?? price),
      low: round2(row.low ?? price),
      previousClose: round2(prevClose),
      marketTime: parseNseIstTime(row.timestamp),
      timestamp: new Date().toISOString(),
    });
  }

  if (!byKey.size) throw new Error("NSE allIndices returned no usable rows");

  // NSE allIndices does not carry BSE SENSEX; fill it from Yahoo if available.
  if (!byKey.has("SENSEX")) {
    try {
      const sensex = await fetchYahooQuote("^BSESN", { timeoutMs: 4000 });
      byKey.set("SENSEX", { key: "SENSEX", label: "SENSEX", yahoo: "^BSESN", ...sensex });
    } catch {
      // Optional index — skip if Yahoo is also unreachable.
    }
  }

  const order = INDEX_SYMBOLS.map((i) => byKey.get(i.key)).filter(Boolean);
  lastError = null;
  lastGoodSnapshot = {
    mode: "nse_live",
    source: "NSE India direct (~1 min exchange snapshot)",
    marketStatus: getMarketStatus(),
    updatedAt: new Date().toISOString(),
    items: order,
  };
  lastSnapshot = lastGoodSnapshot;
  return lastSnapshot;
}

/** Intraday NSE chart ticks aggregated into OHLC candles for the live chart. */
async function fetchNseCandles(indexKey, { interval = "1m", timeoutMs = 7000 } = {}) {
  const nseIndex = NSE_CHART_MAP[indexKey];
  if (!nseIndex) throw new Error(`No NSE chart symbol for ${indexKey}`);
  const intervalSec = { "1m": 60, "2m": 120, "5m": 300, "15m": 900, "30m": 1800, "60m": 3600 }[interval];
  if (!intervalSec) throw new Error("Unsupported interval");

  const json = await nseApiGet(
    `/api/chart-databyindex?index=${encodeURIComponent(nseIndex)}&indices=true`,
    { timeoutMs }
  );
  const points = Array.isArray(json?.chart) ? json.chart : [];
  if (!points.length) throw new Error("NSE chart returned no data");

  const buckets = new Map();
  for (const p of points) {
    const rawTs = Number(p?.[0]);
    const price = Number(p?.[1]);
    if (!Number.isFinite(rawTs) || !Number.isFinite(price)) continue;
    const ms = rawTs < 1e12 ? rawTs * 1000 : rawTs;
    const time = Math.floor(ms / 1000 / intervalSec) * intervalSec;
    const bar = buckets.get(time);
    if (bar) {
      bar.high = Math.max(bar.high, price);
      bar.low = Math.min(bar.low, price);
      bar.close = price;
    } else {
      buckets.set(time, {
        time,
        open: round2(price),
        high: round2(price),
        low: round2(price),
        close: round2(price),
      });
    }
  }

  const candles = [...buckets.values()].sort((a, b) => a.time - b.time);
  if (!candles.length) throw new Error("NSE chart had no valid points");

  const last = candles[candles.length - 1];
  const prevCloseRaw = Number(json?.previousClose);
  const prevClose = Number.isFinite(prevCloseRaw) ? prevCloseRaw : candles[0].open;
  const change = last.close - prevClose;

  return {
    symbol: indexKey,
    name: indexKey,
    currency: "INR",
    interval,
    range: "1d",
    source: "NSE India direct (~1 min exchange feed)",
    marketStatus: getMarketStatus(),
    quote: {
      price: round2(last.close),
      change: round2(change),
      changePercent: round2(prevClose ? (change / prevClose) * 100 : 0),
      high: round2(Math.max(...candles.map((c) => c.high))),
      low: round2(Math.min(...candles.map((c) => c.low))),
      previousClose: round2(prevClose),
      marketTime: new Date(last.time * 1000).toISOString(),
    },
    candles,
    updatedAt: new Date().toISOString(),
  };
}

/** Chart data entry point: provider intraday for 1d, Yahoo for long history. */
export async function fetchChartCandles(symbol, options = {}) {
  const raw = String(symbol || "^NSEI").trim().toUpperCase();
  const mode = (process.env.MARKET_TICKER_MODE || "yahoo").toLowerCase();
  const indexKey = NSE_CHART_MAP[raw] ? raw : Object.keys(NSE_CHART_MAP).find((k) => CHART_TO_YAHOO[k] === raw);
  const interval = String(options.interval || "1m");
  const range = String(options.range || "1d");
  const isIntraday = /m$|h$/.test(interval);
  const useProviderIntraday = isIntraday && (range === "1d" || range === "5d");

  if (mode === "provider" && indexKey && useProviderIntraday) {
    const provider = getProviderName();
    const handler = provider === "angelone" ? getAngelOneCandles : getUpstoxCandles;
    const supported = provider === "angelone" ? ANGELONE_INSTRUMENTS[indexKey] : UPSTOX_INSTRUMENTS[indexKey];
    if (supported) {
      try {
        const result = await handler(indexKey, { ...options, interval, range });
        // On weekends/holidays brokers may return only a couple of bars; top up history from Yahoo.
        if (result.candles?.length < 20) {
          try {
            const yahoo = await fetchYahooCandles(CHART_TO_YAHOO[indexKey], { interval, range });
            const map = new Map(yahoo.candles.map((c) => [c.time, c]));
            for (const c of result.candles || []) map.set(c.time, c);
            result.candles = [...map.values()].sort((a, b) => a.time - b.time);
            result.source += " + Yahoo history";
          } catch {
            // Keep broker bars if Yahoo is unavailable.
          }
        }
        return result;
      } catch (err) {
        lastError = `${provider} chart (${indexKey}): ${err.message}`;
        // Automatic Yahoo fallback so the chart still loads.
      }
    }
  }

  if (mode === "nse" && indexKey && useProviderIntraday) {
    try {
      return await fetchNseCandles(indexKey, { ...options, interval, range });
    } catch (err) {
      lastError = `NSE chart (${indexKey}): ${err.message}`;
      // Automatic Yahoo fallback so the chart still loads.
    }
  }

  // Daily/weekly/monthly or long-range history: Yahoo has reliable EOD history.
  const start = (interval === "1d" || interval === "1wk" || interval === "1mo") ? "2008-01-01" : undefined;
  const yahoo = await fetchYahooCandles(CHART_TO_YAHOO[indexKey] || raw, { interval, range, start });
  // Overlay latest live quote on the last candle so the chart feels current.
  if (isIntraday && lastGoodSnapshot?.items && indexKey) {
    const live = lastGoodSnapshot.items.find((i) => i.key === indexKey);
    if (live?.price && yahoo.candles?.length) {
      const last = yahoo.candles[yahoo.candles.length - 1];
      last.close = round2(live.price);
      last.high = round2(Math.max(last.high, live.price));
      last.low = round2(Math.min(last.low, live.price));
      yahoo.quote = { ...(yahoo.quote || {}), price: live.price, marketTime: live.marketTime || yahoo.quote?.marketTime };
      yahoo.source += " + live quote";
    }
  }
  return yahoo;
}

const CHART_TO_YAHOO = {
  NIFTY: "^NSEI",
  BANKNIFTY: "^NSEBANK",
  SENSEX: "^BSESN",
  FINNIFTY: "NIFTY_FIN_SERVICE.NS",
  INDIAVIX: "^INDIAVIX",
};

async function fetchFromProvider() {
  // Broker WebSocket feed; throws until first real tick arrives so caller can fall back.
  return getProviderName() === "angelone" ? getAngelOneSnapshot() : getUpstoxSnapshot();
}

export async function getTickerSnapshot() {
  const mode = (process.env.MARKET_TICKER_MODE || "yahoo").toLowerCase();

  if (mode === "mock") return buildMockSnapshot();
  if (mode === "nse" || mode === "nse_direct") {
    try {
      return await fetchNseSnapshot();
    } catch (nseErr) {
      lastError = nseErr.message;
      // NSE Akamai bot-protection is common on cloud IPs: degrade to Yahoo real data.
      try {
        const yahoo = await fetchYahooSnapshot();
        yahoo.source = `Yahoo fallback (NSE blocked: ${nseErr.message})`;
        yahoo.stale = true;
        yahoo.error = nseErr.message;
        return yahoo;
      } catch (yahooErr) {
        lastError = yahooErr.message;
        if (lastGoodSnapshot) return { ...lastGoodSnapshot, stale: true, error: yahooErr.message };
        const fallback = buildMockSnapshot();
        fallback.error = yahooErr.message;
        return fallback;
      }
    }
  }
  if (mode === "provider") {
    try {
      return await fetchFromProvider();
    } catch (err) {
      lastError = err.message;
      try {
        const yahoo = await fetchYahooSnapshot();
        yahoo.source = `Yahoo fallback (live feed not ready: ${err.message})`;
        yahoo.stale = true;
        yahoo.error = err.message;
        return yahoo;
      } catch {
        if (lastGoodSnapshot) return { ...lastGoodSnapshot, stale: true, error: err.message };
        const fallback = buildMockSnapshot();
        fallback.error = err.message;
        return fallback;
      }
    }
  }

  // Default: Yahoo Finance live feed, with last-good / mock fallback
  try {
    return await fetchYahooSnapshot();
  } catch (err) {
    lastError = err.message;
    if (lastGoodSnapshot) return { ...lastGoodSnapshot, stale: true, error: err.message };
    const fallback = buildMockSnapshot();
    fallback.error = err.message;
    return fallback;
  }
}

export function startTickerBroadcast(io, intervalMs = 10000) {
  const emit = (snapshot) => io.emit("ticker_update", snapshot);
  const mode = (process.env.MARKET_TICKER_MODE || "yahoo").toLowerCase();

  // Real-time provider pushes ticks directly; no polling needed.
  if (mode === "provider") {
    if (getProviderName() === "angelone" && startAngelOneFeed(io)) {
      return () => stopAngelOneFeed();
    }
    if (getProviderName() === "upstox" && startUpstoxFeed(io)) {
      return () => stopUpstoxFeed();
    }
  }

  // Immediate first poll, then interval
  getTickerSnapshot().then(emit).catch(() => {});

  const timer = setInterval(async () => {
    const snapshot = await getTickerSnapshot();
    emit(snapshot);
  }, intervalMs);

  return () => clearInterval(timer);
}
