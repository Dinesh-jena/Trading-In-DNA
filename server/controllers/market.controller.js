import MarketBias from "../models/MarketBias.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { getTickerSnapshot, fetchYahooQuote, fetchChartCandles } from "../services/marketTicker.service.js";
import { SOCKET_EVENTS } from "../socket/events.js";
import Notification from "../models/Notification.js";
import User from "../models/User.js";

function resolveBiasScopeAdminId(req) {
  if (req.user?.role === "admin") return String(req.user.id);
  if (req.user?.role === "client") return req.user.assignedAdminId ? String(req.user.assignedAdminId) : null;
  if (req.user?.role === "owner") return req.query.adminId ? String(req.query.adminId) : null;
  return null; // unauthenticated / unknown -> global fallback
}

export const getCurrentBias = asyncHandler(async (req, res) => {
  const indexName = (req.query.indexName || "NIFTY").toString().toUpperCase();
  const adminId = resolveBiasScopeAdminId(req);
  const q = { isCurrent: true, indexName };
  if (adminId) q.updatedBy = adminId;
  // If a logged-in client has no assigned admin, don't leak another admin's bias.
  if (req.user?.role === "client" && !adminId) return res.json({ bias: null });

  const bias = await MarketBias.findOne(q)
    .sort({ effectiveDate: -1 })
    .populate("updatedBy", "name role");
  res.json({ bias });
});

export const getBiasHistory = asyncHandler(async (req, res) => {
  const indexName = (req.query.indexName || "NIFTY").toString().toUpperCase();
  const adminId = resolveBiasScopeAdminId(req);
  const q = { indexName };
  if (adminId) q.updatedBy = adminId;
  if (req.user?.role === "client" && !adminId) return res.json({ items: [] });

  const items = await MarketBias.find(q).sort({ effectiveDate: -1 }).limit(30)
    .populate("updatedBy", "name role");
  res.json({ items });
});

export const setBias = asyncHandler(async (req, res) => {
  const { bias, note = "", indexName = "NIFTY" } = req.body;
  const allowed = ["BULLISH", "BEARISH", "SIDEWAYS", "NO_TRADE"];
  if (!allowed.includes(bias)) throw new ApiError(400, "Invalid bias value");

  const idx = String(indexName).toUpperCase();
  // Only flip this admin's own current bias for the index.
  await MarketBias.updateMany({ isCurrent: true, indexName: idx, updatedBy: req.user.id }, { $set: { isCurrent: false } });
  const doc = await MarketBias.create({
    bias,
    note: String(note || "").trim(),
    indexName: idx,
    isCurrent: true,
    effectiveDate: new Date(),
    updatedBy: req.user.id,
  });
  const populated = await MarketBias.findById(doc._id).populate("updatedBy", "name role");

  const io = req.app.get("io");
  if (io) io.to(`admin_room_${req.user.id}`).emit(SOCKET_EVENTS.MARKET_BIAS_UPDATED, { bias: populated });

  // Store notification history for this admin's assigned clients only (best-effort)
  try {
    const clients = await User.find({ role: "client", isActive: true, assignedAdminId: req.user.id }).select("_id");
    if (clients.length) {
      await Notification.insertMany(clients.map((c) => ({
        user: c._id,
        audience: "USER",
        type: "MARKET_BIAS_UPDATED",
        title: `Market bias updated: ${populated.bias}`,
        message: populated.note || `Admin ne ${populated.indexName} bias ${populated.bias} set kiya hai.`,
        meta: { biasId: populated._id, adminId: String(req.user.id), link: "/client/live-signals", severity: "info" },
      })));
    }
  } catch (e) {
    console.error("Bias notification failed:", e.message);
  }

  res.status(201).json({ bias: populated });
});

export const getTicker = asyncHandler(async (_req, res) => {
  const data = await getTickerSnapshot();
  res.json(data);
});

export const getQuotes = asyncHandler(async (req, res) => {
  const raw = String(req.query.symbols || req.query.symbol || "");
  const symbols = raw.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 10);
  if (!symbols.length) throw new ApiError(400, "Provide symbols query param (e.g. RELIANCE.NS,INFY.NS)");

  const settled = await Promise.allSettled(symbols.map((s) => fetchYahooQuote(s)));
  const quotes = [];
  const errors = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") quotes.push(r.value);
    else errors.push({ symbol: symbols[i], message: r.reason?.message || "Failed" });
  });

  res.json({ source: "Yahoo Finance (NSE/BSE, ~15 min delayed)", quotes, errors });
});

const CHART_SYMBOLS = {
  NIFTY: "^NSEI",
  BANKNIFTY: "^NSEBANK",
  SENSEX: "^BSESN",
  FINNIFTY: "NIFTY_FIN_SERVICE.NS",
  INDIAVIX: "^INDIAVIX",
};

export const getCandles = asyncHandler(async (req, res) => {
  const raw = String(req.query.symbol || "NIFTY").trim().toUpperCase();
  const symbol = CHART_SYMBOLS[raw] || raw;
  const interval = String(req.query.interval || "1m");
  const range = String(req.query.range || "1d");
  try {
    const data = await fetchChartCandles(symbol, { interval, range });
    res.json(data);
  } catch (err) {
    throw new ApiError(400, err.message || "Failed to load chart data");
  }
});
