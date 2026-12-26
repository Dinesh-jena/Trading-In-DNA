/**
 * Upstox real-time market data provider (WebSocket Market Data Feed V3).
 *
 * Works with a free read-only Upstox Analytics Token (UPSTOX_ACCESS_TOKEN),
 * generated at https://account.upstox.com/developer/apps#analytics.
 *
 * - Authorize endpoint returns a one-time WSS URL (302 redirect).
 * - Subscribe to indices in `full` mode -> LTPC + intraday OHLC bars.
 * - Feed payload is Protobuf (protos/MarketDataFeed.proto); subscription is JSON binary.
 * - All ticks include `ltpc.ltt` = exact exchange last-traded time (epoch ms).
 */

import { randomUUID } from "crypto";
import path from "path";
import { fileURLToPath } from "url";
import protobuf from "protobufjs";
import WebSocket from "ws";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROTO_PATH = path.resolve(__dirname, "../protos/MarketDataFeed.proto");
const AUTHORIZE_URL = "https://api.upstox.com/v3/feed/market-data-feed/authorize";
const HISTORICAL_URL = "https://api.upstox.com/v3/historical-candle";

export const UPSTOX_INSTRUMENTS = {
  NIFTY: { instrumentKey: "NSE_INDEX|Nifty 50", label: "NIFTY 50" },
  BANKNIFTY: { instrumentKey: "NSE_INDEX|Nifty Bank", label: "BANK NIFTY" },
  SENSEX: { instrumentKey: "BSE_INDEX|SENSEX", label: "SENSEX" },
  FINNIFTY: { instrumentKey: "NSE_INDEX|Nifty Fin Service", label: "FIN NIFTY" },
  INDIAVIX: { instrumentKey: "NSE_INDEX|India VIX", label: "INDIA VIX" },
};

const KEY_BY_INSTRUMENT = Object.fromEntries(
  Object.entries(UPSTOX_INSTRUMENTS).map(([key, v]) => [v.instrumentKey, key])
);

const INTERVAL_MINUTES = { "1m": 1, "2m": 2, "5m": 5, "15m": 15, "30m": 30, "60m": 60 };

const root = protobuf.loadSync(PROTO_PATH);
const FeedResponse = root.lookupType("com.upstox.marketdatafeederv3udapi.rpc.proto.FeedResponse");

const liveState = new Map(); // key -> normalized latest quote + OHLC bars
const historyCache = new Map(); // `${key}:${interval}` -> { candles, fetchedAt }

let ioRef = null;
let ws = null;
let reconnectTimer = null;
let reconnectDelay = 2000;
let running = false;
let lastBroadcastAt = 0;
let lastStatus = "CONNECTING";

function round2(n) {
  return Number(Number(n || 0).toFixed(2));
}

function getToken() {
  return (process.env.UPSTOX_ACCESS_TOKEN || "").trim();
}

function isConfigured() {
  return Boolean(getToken());
}

function getMarketStatus() {
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const ist = new Date(utc + 5.5 * 3600000);
  const day = ist.getDay();
  const mins = ist.getHours() * 60 + ist.getMinutes();
  return day >= 1 && day <= 5 && mins >= 9 * 60 + 15 && mins <= 15 * 60 + 30 ? "OPEN" : "CLOSED";
}

function toEpochSec(value) {
  if (value == null) return null;
  const n = Number(value);
  if (Number.isFinite(n)) return n > 1e12 ? Math.floor(n / 1000) : Math.floor(n);
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : Math.floor(d.getTime() / 1000);
}

function normalizeOhlc(ohlcList) {
  return (ohlcList || [])
    .map((b) => {
      const ts = toEpochSec(b.ts);
      if (!ts) return null;
      return {
        interval: String(b.interval || "1m"),
        time: ts,
        open: round2(b.open),
        high: round2(b.high),
        low: round2(b.low),
        close: round2(b.close),
        volume: Number(b.vol || 0),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.time - b.time);
}

function handleFeedResponse(message) {
  const feeds = message?.feeds || {};
  const changed = [];

  for (const [instrumentKey, feed] of Object.entries(feeds)) {
    const key = KEY_BY_INSTRUMENT[instrumentKey];
    if (!key) continue;

    const ltpc =
      feed?.ltpc ||
      feed?.fullFeed?.indexFF?.ltpc ||
      feed?.fullFeed?.marketFF?.ltpc ||
      feed?.firstLevelWithGreeks?.ltpc;
    if (!ltpc || !Number.isFinite(Number(ltpc.ltp))) continue;

    const price = Number(ltpc.ltp);
    const cp = Number(ltpc.cp || 0);
    const change = cp ? price - cp : 0;
    const changePercent = cp ? (change / cp) * 100 : 0;
    const lttMs = Number(ltpc.ltt);
    const marketTime = Number.isFinite(lttMs) && lttMs > 0
      ? new Date(lttMs).toISOString()
      : new Date().toISOString();

    const ohlc = normalizeOhlc(
      feed?.fullFeed?.indexFF?.marketOHLC?.ohlc ||
      feed?.fullFeed?.marketFF?.marketOHLC?.ohlc
    );

    const prev = liveState.get(key) || {};
    const latestBar = [...ohlc].reverse().find((b) => b.close > 0) || null;
    const item = {
      key,
      label: UPSTOX_INSTRUMENTS[key].label,
      yahoo: null,
      price: round2(price),
      change: round2(change),
      changePercent: round2(changePercent),
      isPositive: change >= 0,
      open: round2(latestBar?.open ?? prev.open ?? (cp || price)),
      high: round2(latestBar?.high ?? Math.max(prev.high || 0, price)),
      low: round2(latestBar?.low ?? Math.min(prev.low || price, price)),
      previousClose: round2(cp || prev.previousClose || price),
      marketTime,
      timestamp: new Date().toISOString(),
      ohlc,
    };
    liveState.set(key, item);
    changed.push(item);
  }

  return changed;
}

export function getUpstoxSnapshot() {
  const items = Object.keys(UPSTOX_INSTRUMENTS)
    .map((k) => liveState.get(k))
    .filter(Boolean)
    .map(({ ohlc: _ohlc, ...rest }) => rest);

  if (!items.length) throw new Error("Upstox live feed has not received ticks yet");

  return {
    mode: "provider_upstox",
    source: "Upstox WebSocket (real-time, <1 sec)",
    marketStatus: getMarketStatus(),
    updatedAt: new Date().toISOString(),
    items,
  };
}

/** Merge Upstox historical candles (REST) with live WebSocket OHLC/ticks. */
export async function getUpstoxCandles(indexKey, { interval = "1m", timeoutMs = 6000 } = {}) {
  const cfg = UPSTOX_INSTRUMENTS[indexKey];
  const minutes = INTERVAL_MINUTES[interval];
  if (!cfg || !minutes) throw new Error(`Unsupported Upstox index/interval: ${indexKey}/${interval}`);

  const token = getToken();
  if (!token) throw new Error("UPSTOX_ACCESS_TOKEN is not configured");

  const cacheKey = `${indexKey}:${interval}`;
  let candles = historyCache.get(cacheKey)?.candles;

  if (!candles) {
    const url = `${HISTORICAL_URL}/${encodeURIComponent(cfg.instrumentKey)}/minutes/${minutes}/1`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`Upstox historical HTTP ${res.status}`);
    const json = await res.json();
    const rows = json?.data?.candles || [];
    candles = rows
      .map((r) => {
        const time = toEpochSec(r[0]);
        if (!time || ![1, 2, 3, 4, 5].every((i) => Number.isFinite(Number(r[i])))) return null;
        return {
          time,
          open: round2(r[1]),
          high: round2(r[2]),
          low: round2(r[3]),
          close: round2(r[4]),
          volume: Number(r[5] || 0),
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.time - b.time);
    if (!candles.length) throw new Error("Upstox historical returned no candles");
    historyCache.set(cacheKey, { candles, fetchedAt: Date.now() });
  }

  // Overlay live OHLC bars from the WebSocket feed.
  const live = liveState.get(indexKey);
  const merged = new Map(candles.map((c) => [c.time, c]));
  const targetInterval = String(minutes);
  for (const bar of live?.ohlc || []) {
    const barMins = String(bar.interval || "").replace(/m$/i, "");
    if (barMins !== targetInterval) continue;
    const bucket = Math.floor(bar.time / (minutes * 60)) * (minutes * 60);
    const prev = merged.get(bucket);
    merged.set(bucket, prev
      ? {
          ...prev,
          open: bar.open || prev.open,
          high: Math.max(prev.high, bar.high),
          low: Math.min(prev.low, bar.low),
          close: bar.close || prev.close,
        }
      : { time: bucket, open: bar.open, high: bar.high, low: bar.low, close: bar.close, volume: bar.volume });
  }

  // Apply the absolute latest tick to the last candle so it moves in real time.
  if (live && Number.isFinite(Number(live.price))) {
    const sec = toEpochSec(live.marketTime);
    if (sec) {
      const bucket = Math.floor(sec / (minutes * 60)) * (minutes * 60);
      const last = merged.get(bucket);
      if (last) {
        merged.set(bucket, {
          ...last,
          high: Math.max(last.high, live.price),
          low: Math.min(last.low, live.price),
          close: live.price,
        });
      } else if (bucket > (merged.size ? [...merged.keys()].pop() : 0)) {
        merged.set(bucket, {
          time: bucket,
          open: live.price,
          high: live.price,
          low: live.price,
          close: live.price,
        });
      }
    }
  }

  const finalCandles = [...merged.values()].sort((a, b) => a.time - b.time);
  const lastCandle = finalCandles[finalCandles.length - 1];

  return {
    symbol: indexKey,
    name: cfg.label,
    currency: "INR",
    interval,
    range: "1d",
    source: "Upstox WebSocket + historical (real-time)",
    marketStatus: getMarketStatus(),
    quote: {
      price: live?.price ?? lastCandle.close,
      change: live?.change ?? 0,
      changePercent: live?.changePercent ?? 0,
      high: live?.high ?? Math.max(...finalCandles.map((c) => c.high)),
      low: live?.low ?? Math.min(...finalCandles.map((c) => c.low)),
      previousClose: live?.previousClose ?? null,
      marketTime: live?.marketTime ?? new Date(lastCandle.time * 1000).toISOString(),
    },
    candles: finalCandles,
    updatedAt: new Date().toISOString(),
  };
}

function emitSnapshot(force = false) {
  if (!ioRef) return;
  const now = Date.now();
  if (!force && now - lastBroadcastAt < 300) return; // max ~3 updates/sec
  lastBroadcastAt = now;
  try {
    ioRef.emit("ticker_update", getUpstoxSnapshot());
  } catch (err) {
    console.error("[upstox] emitSnapshot:", err.message);
  }
}

function emitStatus(status) {
  lastStatus = status;
  ioRef?.emit("provider_status", { provider: "upstox", status, at: new Date().toISOString() });
}

async function connectOnce() {
  const token = getToken();
  if (!token) throw new Error("UPSTOX_ACCESS_TOKEN not set");

  // Step 1: get one-time WSS URL (302 redirect) from authorize endpoint
  const authRes = await fetch(AUTHORIZE_URL, {
    headers: { Authorization: `Bearer ${token}`, Accept: "*/*" },
    redirect: "manual",
    signal: AbortSignal.timeout(8000),
  });
  const location = authRes.headers.get("location");
  if (!location) {
    throw new Error(`Upstox authorize HTTP ${authRes.status} (check token)`);
  }
  const wsUrl = location.replace(/^http:/i, "wss:");

  // Step 2: open WebSocket
  await new Promise((resolve, reject) => {
    const socket = new WebSocket(wsUrl);
    ws = socket;
    let settled = false;

    socket.on("open", () => {
      settled = true;
      reconnectDelay = 2000;
      emitStatus("CONNECTED");
      console.log("[upstox] WebSocket connected");

      const subscribe = {
        guid: randomUUID(),
        method: "sub",
        data: {
          mode: "full",
          instrumentKeys: Object.values(UPSTOX_INSTRUMENTS).map((i) => i.instrumentKey),
        },
      };
      socket.send(Buffer.from(JSON.stringify(subscribe)), { binary: true });
      resolve();
    });

    socket.on("message", (data, isBinary) => {
      if (!isBinary) return;
      try {
        const message = FeedResponse.decode(data);
        if (message.type === "market_info") {
          const seg = message.marketInfo?.segmentStatus || {};
          emitStatus(seg.NSE_INDEX === "NORMAL_OPEN" || seg.BSE_INDEX === "NORMAL_OPEN" ? "OPEN" : "CLOSED");
          return;
        }
        const changed = handleFeedResponse(message);
        if (changed.length) {
          emitSnapshot(false);
          ioRef?.emit("chart_tick", {
            items: changed.map(({ key, price, marketTime, ohlc }) => ({
              key, price, marketTime, ohlc: ohlc.slice(-5),
            })),
            at: new Date().toISOString(),
          });
        }
      } catch (err) {
        console.error("[upstox] decode error:", err.message);
      }
    });

    socket.on("error", (err) => {
      console.error("[upstox] WebSocket error:", err.message);
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    socket.on("close", (code) => {
      ws = null;
      emitStatus("RECONNECTING");
      if (running && !settled) {
        settled = true;
        reject(new Error(`WebSocket closed during connect (${code})`));
      }
      if (running) scheduleReconnect();
    });
  });
}

function scheduleReconnect() {
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(async () => {
    if (!running) return;
    try {
      await connectOnce();
    } catch (err) {
      console.error("[upstox] reconnect failed:", err.message);
      reconnectDelay = Math.min(reconnectDelay * 1.5, 15000);
      scheduleReconnect();
    }
  }, reconnectDelay);
}

/** Start the Upstox feed and broadcast ticks through Socket.IO. */
export function startUpstoxFeed(io) {
  ioRef = io || null;
  if (!isConfigured()) {
    console.warn("[upstox] UPSTOX_ACCESS_TOKEN missing — provider feed not started");
    return false;
  }
  if (running) return true;
  running = true;
  emitStatus("CONNECTING");
  connectOnce().catch((err) => {
    console.error("[upstox] initial connect failed:", err.message);
    scheduleReconnect();
  });
  return true;
}

export function stopUpstoxFeed() {
  running = false;
  clearTimeout(reconnectTimer);
  ws?.close();
  ws = null;
}

export const upstoxStatus = () => ({ configured: isConfigured(), status: lastStatus, cachedKeys: [...liveState.keys()] });
