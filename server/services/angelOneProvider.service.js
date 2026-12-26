/**
 * Angel One SmartAPI real-time market data provider (WebSocket 2.0).
 *
 * Free market-data + historical API. Needs:
 *   MARKET_PROVIDER=angelone
 *   ANGELONE_API_KEY, ANGELONE_CLIENT_CODE
 *   Plus ONE of:
 *     - ANGELONE_REFRESH_TOKEN (auto-mints daily JWT), or
 *     - ANGELONE_TOTP_SECRET + ANGELONE_PASSWORD (auto-login via RFC6238 TOTP), or
 *     - ANGELONE_JWT_TOKEN + ANGELONE_FEED_TOKEN (manual short-lived override)
 *
 * Ticks are binary frames: 1-byte mode, 1-byte exchange, 25-byte token,
 * then little-endian int64 fields; all prices are in paise (divide by 100).
 */

import { createHmac, randomBytes } from "crypto";
import WebSocket from "ws";

const REST_BASE = "https://apiconnect.angelone.in";
const WS_URL = process.env.ANGELONE_WS_URL || "wss://smartapisocket.angelone.in/smart-stream";
const LOGIN_PATH = "/rest/auth/angelbroking/user/v1/loginByPassword";
const TOKEN_PATH = "/rest/auth/angelbroking/jwt/v1/generateTokens";
const CANDLE_PATH = "/rest/secure/angelbroking/historical/v1/getCandleData";

// Subscribe both new ("999...") and legacy tokens; whichever feed responds wins.
export const ANGELONE_INSTRUMENTS = {
  NIFTY: { label: "NIFTY 50", exchangeType: 1, exchange: "NSE", tokens: ["99926000", "26000"] },
  BANKNIFTY: { label: "BANK NIFTY", exchangeType: 1, exchange: "NSE", tokens: ["99926009", "26009"] },
  FINNIFTY: { label: "FIN NIFTY", exchangeType: 1, exchange: "NSE", tokens: ["99926037", "26037"] },
  INDIAVIX: { label: "INDIA VIX", exchangeType: 1, exchange: "NSE", tokens: ["99926017", "26017"] },
  SENSEX: { label: "SENSEX", exchangeType: 3, exchange: "BSE", tokens: ["99919000", "19000"] },
};

const KEY_BY_TOKEN = new Map();
for (const [key, cfg] of Object.entries(ANGELONE_INSTRUMENTS)) {
  for (const token of cfg.tokens) KEY_BY_TOKEN.set(`${cfg.exchangeType}:${token}`, key);
}

const CANDLE_INTERVAL = { "1m": "ONE_MINUTE", "5m": "FIVE_MINUTE", "15m": "FIFTEEN_MINUTE", "30m": "THIRTY_MINUTE", "60m": "ONE_HOUR" };
const INTERVAL_SEC = { "1m": 60, "2m": 60, "5m": 300, "15m": 900, "30m": 1800, "60m": 3600 };

const liveState = new Map();
const historyCache = new Map();

let session = null; // { jwtToken, feedToken, refreshToken, expiresAt }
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

function env(name) {
  return (process.env[name] || "").trim();
}

export function isAngelOneConfigured() {
  if (!env("ANGELONE_API_KEY") || !env("ANGELONE_CLIENT_CODE")) return false;
  return Boolean(
    env("ANGELONE_REFRESH_TOKEN") ||
    (env("ANGELONE_TOTP_SECRET") && env("ANGELONE_PASSWORD")) ||
    (env("ANGELONE_JWT_TOKEN") && env("ANGELONE_FEED_TOKEN"))
  );
}

function getMarketStatus() {
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const ist = new Date(utc + 5.5 * 3600000);
  const day = ist.getDay();
  const mins = ist.getHours() * 60 + ist.getMinutes();
  return day >= 1 && day <= 5 && mins >= 9 * 60 + 15 && mins <= 15 * 60 + 30 ? "OPEN" : "CLOSED";
}

/** RFC 6238 TOTP (SHA1, 30s step, 6 digits) from base32 secret. */
function generateTotp(secret, stepSec = 30) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const clean = String(secret || "").toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = "";
  for (const ch of clean) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const key = Buffer.alloc(Math.floor(bits.length / 8));
  for (let i = 0; i < key.length; i++) key[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);

  const counter = Math.floor(Date.now() / 1000 / stepSec);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1000000;
  return String(code).padStart(6, "0");
}

function commonHeaders() {
  return {
    "Content-type": "application/json",
    Accept: "application/json",
    "X-PrivateKey": env("ANGELONE_API_KEY"),
    "X-APIKey": env("ANGELONE_API_KEY"),
    "X-SourceID": "WEB",
    "X-UserType": "USER",
    "X-ClientLocalIP": "127.0.0.1",
    "X-ClientPublicIP": "127.0.0.1",
    "X-MACAddress": "00:00:00:00:00:00",
  };
}

async function postJson(path, body, headers = {}) {
  const res = await fetch(`${REST_BASE}${path}`, {
    method: "POST",
    headers: { ...commonHeaders(), ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.status === false) {
    throw new Error(json?.message || `Angel One HTTP ${res.status}`);
  }
  return json;
}

async function renewSession() {
  const refresh = env("ANGELONE_REFRESH_TOKEN") || session?.refreshToken;
  if (refresh) {
    try {
      const json = await postJson(TOKEN_PATH, { refreshToken: refresh }, {
        Authorization: `Bearer ${refresh}`,
      });
      if (json?.data?.jwtToken) {
        session = {
          jwtToken: json.data.jwtToken,
          feedToken: json.data.feedToken || session?.feedToken,
          refreshToken: json.data.refreshToken || refresh,
          expiresAt: Date.now() + 30 * 60 * 1000,
        };
        return session;
      }
    } catch (err) {
      console.warn("[angelone] refresh token failed:", err.message);
    }
  }

  const totpSecret = env("ANGELONE_TOTP_SECRET");
  const password = env("ANGELONE_PASSWORD");
  const clientCode = env("ANGELONE_CLIENT_CODE");
  if (totpSecret && password && clientCode) {
    // Retry once on 403: TOTP can straddle a 30s step boundary or Angel One may rate-limit.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const json = await postJson(LOGIN_PATH, {
          clientcode: clientCode,
          password,
          totp: generateTotp(totpSecret),
        });
        if (json?.data?.jwtToken) {
          session = {
            jwtToken: json.data.jwtToken,
            feedToken: json.data.feedToken,
            refreshToken: json.data.refreshToken,
            expiresAt: Date.now() + 30 * 60 * 1000,
          };
          console.log("[angelone] auto-login successful via TOTP");
          return session;
        }
      } catch (err) {
        if (attempt === 1 || !/403/.test(err.message)) throw err;
        console.warn("[angelone] TOTP login 403, retrying with fresh code...");
        await new Promise((r) => setTimeout(r, 1200));
      }
    }
  }

  const jwt = env("ANGELONE_JWT_TOKEN");
  const feed = env("ANGELONE_FEED_TOKEN");
  if (jwt && feed) {
    session = { jwtToken: jwt, feedToken: feed, refreshToken: refresh, expiresAt: Date.now() + 6 * 3600 * 1000 };
    return session;
  }
  throw new Error("Angel One session unavailable (check refresh token or TOTP/password)");
}

async function getSession(force = false) {
  if (!force && session && Date.now() < session.expiresAt) return session;
  return renewSession();
}

function int64LE(buf, offset) {
  return Number(buf.readBigInt64LE(offset));
}

function parseTick(buf) {
  if (!buf || buf.length < 51) return null;
  const subscriptionMode = buf[0];
  const exchangeType = buf[1];
  let token = "";
  for (let i = 2; i < 27; i++) {
    if (buf[i] === 0) break;
    token += String.fromCharCode(buf[i]);
  }
  const key = KEY_BY_TOKEN.get(`${exchangeType}:${token}`);
  if (!key) return null;

  const exchangeTs = int64LE(buf, 35);
  const ltpPaise = int64LE(buf, 43);
  if (!ltpPaise) return null;

  let open = null, high = null, low = null, close = null, lttMs = exchangeTs;
  if ((subscriptionMode === 2 || subscriptionMode === 3) && buf.length >= 131) {
    open = int64LE(buf, 91) / 100;
    high = int64LE(buf, 99) / 100;
    low = int64LE(buf, 107) / 100;
    close = int64LE(buf, 115) / 100;
    const lastTradedTs = int64LE(buf, 123);
    if (lastTradedTs > 0) lttMs = lastTradedTs;
  }

  // Angel One timestamps are epoch ms (sometimes seconds on legacy feeds).
  if (lttMs > 0 && lttMs < 1e11) lttMs *= 1000;
  const marketTime = lttMs > 0 ? new Date(lttMs).toISOString() : new Date().toISOString();
  const price = round2(ltpPaise / 100);
  const prev = liveState.get(key) || {};

  return {
    key,
    label: ANGELONE_INSTRUMENTS[key].label,
    price,
    cp: Number.isFinite(close) && close > 0 ? round2(close) : (prev.previousClose || price),
    open: Number.isFinite(open) && open > 0 ? round2(open) : (prev.open || price),
    high: Number.isFinite(high) && high > 0 ? round2(high) : Math.max(prev.high || 0, price),
    low: Number.isFinite(low) && low > 0 ? round2(low) : Math.min(prev.low || price, price),
    marketTime,
  };
}

function applyTick(tick) {
  const change = round2(tick.price - tick.cp);
  const changePercent = tick.cp ? round2((change / tick.cp) * 100) : 0;
  const barSec = Math.floor(new Date(tick.marketTime).getTime() / 1000 / 60) * 60;
  const item = {
    key: tick.key,
    label: tick.label,
    yahoo: null,
    price: tick.price,
    change,
    changePercent,
    isPositive: change >= 0,
    open: tick.open,
    high: tick.high,
    low: tick.low,
    previousClose: tick.cp,
    marketTime: tick.marketTime,
    timestamp: new Date().toISOString(),
    ohlc: [{
      interval: "1m",
      time: barSec,
      open: tick.open,
      high: tick.high,
      low: tick.low,
      close: tick.price,
    }],
  };
  liveState.set(tick.key, item);
  return item;
}

export function getAngelOneSnapshot() {
  const items = Object.keys(ANGELONE_INSTRUMENTS)
    .map((k) => liveState.get(k))
    .filter(Boolean)
    .map(({ ohlc: _ohlc, ...rest }) => rest);
  if (!items.length) throw new Error("Angel One feed has not received ticks yet");
  return {
    mode: "provider_angelone",
    source: "Angel One SmartAPI WebSocket (real-time, <1 sec)",
    marketStatus: getMarketStatus(),
    updatedAt: new Date().toISOString(),
    items,
  };
}

function istStamp(date) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

/** Angel One candle timestamps are IST strings like "2026-12-24 09:15". Convert to UTC epoch seconds. */
function parseIstCandleTime(value) {
  const m = String(value || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : Math.floor(d.getTime() / 1000);
  }
  const utcMs = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) - 5.5 * 3600000;
  return Math.floor(utcMs / 1000);
}

export async function getAngelOneCandles(indexKey, { interval = "1m", timeoutMs = 7000 } = {}) {
  const cfg = ANGELONE_INSTRUMENTS[indexKey];
  const candleInterval = CANDLE_INTERVAL[interval];
  if (!cfg || !candleInterval) throw new Error(`Unsupported Angel One index/interval: ${indexKey}/${interval}`);

  const cacheKey = `${indexKey}:${interval}`;
  const cached = historyCache.get(cacheKey);
  let candles = cached && Date.now() - cached.fetchedAt < 3 * 60 * 1000 ? cached.candles : null;
  if (!candles) {
    const { jwtToken } = await getSession();
    const now = new Date();
    const istNow = new Date(now.getTime() + 5.5 * 3600000 + now.getTimezoneOffset() * 60000);
    const todate = istStamp(new Date(istNow.getTime() + 5 * 60000));

    // Try today's session first; on weekends/holidays widen to the last trading session.
    for (const backHours of [6, 24, 24 * 5]) {
      const fromdate = istStamp(new Date(istNow.getTime() - backHours * 3600000));
      const json = await postJson(CANDLE_PATH, {
        exchange: cfg.exchange,
        symboltoken: cfg.tokens[0],
        interval: candleInterval,
        fromdate,
        todate,
      }, { Authorization: `Bearer ${jwtToken}` });

      candles = (Array.isArray(json?.data) ? json.data : [])
        .map((r) => {
          const ts = parseIstCandleTime(r[0]);
          if (!ts || ![1, 2, 3, 4, 5].every((i) => Number.isFinite(Number(r[i])))) return null;
          return { time: ts, open: round2(r[1]), high: round2(r[2]), low: round2(r[3]), close: round2(r[4]), volume: Number(r[5] || 0) };
        })
        .filter(Boolean)
        .sort((a, b) => a.time - b.time)
        .slice(-1500);
      if (candles.length) break;
    }
    if (!candles?.length) throw new Error("Angel One historical returned no candles");
    historyCache.set(cacheKey, { candles, fetchedAt: Date.now() });
  }

  // Overlay the absolute latest WebSocket tick onto the last candle.
  const live = liveState.get(indexKey);
  const merged = new Map(candles.map((c) => [c.time, c]));
  if (live) {
    const sec = Math.floor(new Date(live.marketTime).getTime() / 1000);
    const bucket = Math.floor(sec / (INTERVAL_SEC[interval] || 60)) * (INTERVAL_SEC[interval] || 60);
    const prev = merged.get(bucket);
    merged.set(bucket, prev
      ? { ...prev, high: Math.max(prev.high, live.price), low: Math.min(prev.low, live.price), close: live.price }
      : { time: bucket, open: live.price, high: live.price, low: live.price, close: live.price });
  }
  const finalCandles = [...merged.values()].sort((a, b) => a.time - b.time);

  return {
    symbol: indexKey,
    name: cfg.label,
    currency: "INR",
    interval,
    range: "1d",
    source: "Angel One SmartAPI WebSocket + historical (real-time)",
    marketStatus: getMarketStatus(),
    quote: {
      price: live?.price ?? finalCandles[finalCandles.length - 1].close,
      change: live?.change ?? 0,
      changePercent: live?.changePercent ?? 0,
      high: live?.high ?? Math.max(...finalCandles.map((c) => c.high)),
      low: live?.low ?? Math.min(...finalCandles.map((c) => c.low)),
      previousClose: live?.previousClose ?? null,
      marketTime: live?.marketTime ?? new Date(finalCandles[finalCandles.length - 1].time * 1000).toISOString(),
    },
    candles: finalCandles,
    updatedAt: new Date().toISOString(),
  };
}

function emitSnapshot(force = false) {
  if (!ioRef) return;
  const now = Date.now();
  if (!force && now - lastBroadcastAt < 300) return;
  lastBroadcastAt = now;
  try {
    ioRef.emit("ticker_update", getAngelOneSnapshot());
  } catch (err) {
    console.error("[angelone] emitSnapshot:", err.message);
  }
}

function emitStatus(status) {
  lastStatus = status;
  ioRef?.emit("provider_status", { provider: "angelone", status, at: new Date().toISOString() });
}

async function connectOnce() {
  const { jwtToken, feedToken } = await getSession(true);
  const apiKey = env("ANGELONE_API_KEY");
  const clientCode = env("ANGELONE_CLIENT_CODE");

  await new Promise((resolve, reject) => {
    const socket = new WebSocket(WS_URL, {
      headers: {
        Authorization: jwtToken,
        "x-api-key": apiKey,
        "x-client-code": clientCode,
        "x-feed-token": feedToken,
      },
    });
    ws = socket;
    let settled = false;

    socket.on("open", () => {
      settled = true;
      reconnectDelay = 2000;
      emitStatus("CONNECTED");
      console.log("[angelone] WebSocket 2.0 connected");

      const tokenList = [{ exchangeType: 1, tokens: [] }, { exchangeType: 3, tokens: [] }];
      for (const cfg of Object.values(ANGELONE_INSTRUMENTS)) {
        const group = tokenList.find((g) => g.exchangeType === cfg.exchangeType);
        group.tokens.push(...cfg.tokens);
      }
      socket.send(JSON.stringify({
        correlationID: randomBytes(5).toString("hex").toUpperCase(),
        action: 1, // subscribe
        params: { mode: 3, tokenList }, // 3 = SNAP_QUOTE (LTP + OHLC + ltt)
      }));
      resolve();
    });

    socket.on("message", (data, isBinary) => {
      if (!isBinary) return;
      const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
      if (buf.length === 1 && buf.toString() === "p" && socket.readyState === WebSocket.OPEN) {
        socket.send("pong");
        return;
      }
      const tick = parseTick(buf);
      if (!tick) return;
      const item = applyTick(tick);
      emitSnapshot(false);
      ioRef?.emit("chart_tick", {
        items: [{ key: item.key, price: item.price, marketTime: item.marketTime, ohlc: item.ohlc }],
        at: new Date().toISOString(),
      });
    });

    socket.on("error", (err) => {
      console.error("[angelone] WebSocket error:", err.message);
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
      console.error("[angelone] reconnect failed:", err.message);
      reconnectDelay = Math.min(reconnectDelay * 1.5, 15000);
      scheduleReconnect();
    }
  }, reconnectDelay);
}

export function startAngelOneFeed(io) {
  ioRef = io || null;
  if (!isAngelOneConfigured()) {
    console.warn("[angelone] credentials missing — feed not started");
    return false;
  }
  if (running) return true;
  running = true;
  emitStatus("CONNECTING");
  connectOnce().catch((err) => {
    console.error("[angelone] initial connect failed:", err.message);
    scheduleReconnect();
  });
  return true;
}

export function stopAngelOneFeed() {
  running = false;
  clearTimeout(reconnectTimer);
  ws?.close();
  ws = null;
}

export const angelOneStatus = () => ({ configured: isAngelOneConfigured(), status: lastStatus, cachedKeys: [...liveState.keys()] });
