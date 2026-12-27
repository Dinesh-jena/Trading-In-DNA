import mongoose from "mongoose";
import ChartLevel from "../models/ChartLevel.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";

const ALLOWED_TYPES = ["support", "resistance", "entry", "sl", "target", "custom"];
const ALLOWED_STYLES = ["solid", "dashed", "dotted"];

function normalizeSymbol(symbol) {
  return String(symbol || "NIFTY50").trim().toUpperCase() || "NIFTY50";
}

function normalizePayload(body = {}) {
  const payload = {};
  if (body.symbol !== undefined) payload.symbol = normalizeSymbol(body.symbol);
  if (body.price !== undefined) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price <= 0) throw new ApiError(400, "Valid price is required");
    payload.price = Number(price.toFixed(2));
  }
  if (body.type !== undefined) {
    const type = String(body.type).toLowerCase();
    if (!ALLOWED_TYPES.includes(type)) throw new ApiError(400, "Invalid level type");
    payload.type = type;
  }
  if (body.label !== undefined) payload.label = String(body.label || "").trim().slice(0, 60);
  if (body.color !== undefined) payload.color = String(body.color || "#f59e0b").trim();
  if (body.lineStyle !== undefined) {
    const lineStyle = String(body.lineStyle).toLowerCase();
    if (!ALLOWED_STYLES.includes(lineStyle)) throw new ApiError(400, "Invalid line style");
    payload.lineStyle = lineStyle;
  }
  if (body.isVisible !== undefined) payload.isVisible = Boolean(body.isVisible);
  if (body.alertEnabled !== undefined) payload.alertEnabled = Boolean(body.alertEnabled);
  if (body.alertTriggered !== undefined) payload.alertTriggered = Boolean(body.alertTriggered);
  return payload;
}

export const listChartLevels = asyncHandler(async (req, res) => {
  const symbol = normalizeSymbol(req.query.symbol || "NIFTY50");
  const items = await ChartLevel.find({ userId: req.user.id, symbol }).sort({ createdAt: -1 }).lean();
  res.json({ items });
});

export const createChartLevel = asyncHandler(async (req, res) => {
  const payload = normalizePayload(req.body);
  if (payload.price === undefined) throw new ApiError(400, "Price is required");
  const item = await ChartLevel.create({
    userId: req.user.id,
    symbol: payload.symbol || normalizeSymbol(req.body.symbol || "NIFTY50"),
    price: payload.price,
    type: payload.type || "custom",
    label: payload.label || "",
    color: payload.color || "#f59e0b",
    lineStyle: payload.lineStyle || "solid",
    isVisible: payload.isVisible !== undefined ? payload.isVisible : true,
    alertEnabled: payload.alertEnabled !== undefined ? payload.alertEnabled : false,
    alertTriggered: false,
  });
  res.status(201).json({ item });
});

export const updateChartLevel = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid level id");
  const payload = normalizePayload(req.body);
  if (Object.keys(payload).length === 0) throw new ApiError(400, "No valid fields to update");

  const item = await ChartLevel.findOne({ _id: id, userId: req.user.id });
  if (!item) throw new ApiError(404, "Level not found");

  Object.assign(item, payload);
  // If price/alert toggled back on, allow re-trigger
  if (payload.alertEnabled === true && payload.alertTriggered === undefined) item.alertTriggered = false;
  if (payload.price !== undefined && payload.alertTriggered === undefined) item.alertTriggered = false;
  await item.save();
  res.json({ item });
});

export const deleteChartLevel = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid level id");
  const item = await ChartLevel.findOneAndDelete({ _id: id, userId: req.user.id });
  if (!item) throw new ApiError(404, "Level not found");
  res.json({ success: true });
});
