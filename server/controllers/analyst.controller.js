import mongoose from "mongoose";
import User from "../models/User.js";
import AdminSignal from "../models/AdminSignal.js";
import AdminReview from "../models/AdminReview.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { computeSignalPerformance } from "../services/signalPoints.service.js";
import { round2 } from "../utils/calc.js";

async function getAnalystCard(admin) {
  const adminId = admin._id;
  const [signals, reviewsAgg, totalAssigned] = await Promise.all([
    AdminSignal.find({ createdBy: adminId }).select("status resultType winPoints lossPoints points"),
    AdminReview.aggregate([
      { $match: { adminId: new mongoose.Types.ObjectId(String(adminId)) } },
      { $group: { _id: "$adminId", avgRating: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]),
    User.countDocuments({ role: "client", assignedAdminId: adminId }),
  ]);

  const perf = computeSignalPerformance(signals);
  const r = reviewsAgg[0];

  return {
    id: admin._id,
    name: admin.name,
    analystProfile: admin.analystProfile || { bio: "", tradingStyle: "", sebiRegNo: "" },
    isActive: admin.isActive !== false,
    accuracy: perf.winRate,
    winRate: perf.winRate,
    avgRating: r ? round2(r.avgRating) : 0,
    reviewCount: r?.count || 0,
    totalClosedSignals: perf.totalSignals,
    netPoints: perf.totalPoints,
    totalAssignedClients: totalAssigned,
    performance: {
      totalSignals: perf.totalSignals,
      wins: perf.wins,
      losses: perf.losses,
      winRate: perf.winRate,
      totalPoints: perf.totalPoints,
      winPoints: perf.winPoints,
      lossPoints: perf.lossPoints,
    },
  };
}

export const listSuggestedAnalysts = asyncHandler(async (_req, res) => {
  const admins = await User.find({ role: "admin", isActive: true })
    .select("name analystProfile isActive")
    .lean();

  const items = await Promise.all(admins.map((a) => getAnalystCard(a)));

  // Rank by accuracy (winRate) then avgRating then reviewCount then net points.
  items.sort((a, b) =>
    (b.accuracy - a.accuracy) ||
    (b.avgRating - a.avgRating) ||
    (b.reviewCount - a.reviewCount) ||
    (b.netPoints - a.netPoints)
  );

  res.json({ items });
});

export const selectAnalyst = asyncHandler(async (req, res) => {
  if (req.user?.role !== "client") throw new ApiError(403, "Only clients can select an analyst");

  const { adminId } = req.body || {};
  if (!mongoose.isValidObjectId(adminId)) throw new ApiError(400, "Invalid admin id");

  const [client, admin] = await Promise.all([
    User.findById(req.user.id),
    User.findOne({ _id: adminId, role: "admin", isActive: true }).select("_id name"),
  ]);
  if (!client) throw new ApiError(404, "Client not found");
  if (!admin) throw new ApiError(404, "Active analyst not found");

  // Allow selection for unassigned clients (organic flow). If already assigned, keep it explicit.
  if (client.assignedAdminId && String(client.assignedAdminId) !== String(admin._id)) {
    throw new ApiError(400, "You are already assigned to an analyst. Contact support/owner for transfer.");
  }

  client.assignedAdminId = admin._id;
  client.acquisitionSource = client.acquisitionSource || "organic";
  await client.save();

  res.json({
    message: "Analyst selected successfully",
    assignedAdminId: String(admin._id),
    acquisitionSource: client.acquisitionSource,
  });
});

export const upsertReview = asyncHandler(async (req, res) => {
  if (req.user?.role !== "client") throw new ApiError(403, "Only clients can submit reviews");

  const { adminId, rating, comment } = req.body || {};
  if (!mongoose.isValidObjectId(adminId)) throw new ApiError(400, "Invalid admin id");

  const client = await User.findById(req.user.id).select("assignedAdminId role");
  if (!client) throw new ApiError(404, "Client not found");

  // Verified review only: client must be connected to this admin.
  if (!client.assignedAdminId || String(client.assignedAdminId) !== String(adminId)) {
    throw new ApiError(403, "You can review only the analyst you are connected to");
  }

  const admin = await User.findOne({ _id: adminId, role: "admin" }).select("_id");
  if (!admin) throw new ApiError(404, "Analyst not found");

  const ratingNum = Number(rating);
  if (!Number.isFinite(ratingNum) || ratingNum < 1 || ratingNum > 5) {
    throw new ApiError(400, "Rating must be between 1 and 5");
  }

  const review = await AdminReview.findOneAndUpdate(
    { clientId: req.user.id, adminId },
    { $set: { rating: ratingNum, comment: String(comment || "").trim() } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );

  res.status(201).json({ review });
});

export const getAnalystReviews = asyncHandler(async (req, res) => {
  const { adminId } = req.params;
  if (!mongoose.isValidObjectId(adminId)) throw new ApiError(400, "Invalid admin id");

  const [items, summaryAgg] = await Promise.all([
    AdminReview.find({ adminId })
      .populate("clientId", "name")
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean(),
    AdminReview.aggregate([
      { $match: { adminId: new mongoose.Types.ObjectId(adminId) } },
      { $group: { _id: "$adminId", avgRating: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]),
  ]);

  const s = summaryAgg[0];
  res.json({
    items,
    summary: {
      avgRating: s ? round2(s.avgRating) : 0,
      reviewCount: s?.count || 0,
    },
  });
});

export const trackReferralClick = asyncHandler(async (req, res) => {
  const code = String(req.params.code || req.query.code || "").trim().toUpperCase();
  if (!code) throw new ApiError(400, "Referral code is required");

  // POST = record click, GET = validate/preview only (no increment).
  const shouldIncrement = req.method === "POST";
  const query = { referralCode: code, role: "admin", isActive: true };
  const admin = shouldIncrement
    ? await User.findOneAndUpdate(query, { $inc: { referralClicks: 1 } }, { new: true }).select("name referralCode analystProfile")
    : await User.findOne(query).select("name referralCode analystProfile");

  if (!admin) throw new ApiError(404, "Invalid referral code");

  res.json({
    valid: true,
    referralCode: admin.referralCode,
    admin: {
      name: admin.name,
      analystProfile: admin.analystProfile || { bio: "", tradingStyle: "", sebiRegNo: "" },
    },
  });
});
