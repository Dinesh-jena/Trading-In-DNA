import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";

function signToken(user) {
  return jwt.sign(
    { id: user._id, email: user.email, name: user.name, role: user.role || "client" },
    process.env.JWT_SECRET || "dev_secret_change_me",
    { expiresIn: "7d" }
  );
}

function safeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role || "client",
    isActive: user.isActive !== false,
    tradingProfile: user.tradingProfile,
    assignedAdminId: user.assignedAdminId || null,
    acquisitionSource: user.acquisitionSource || null,
    referralCode: user.referralCode || null,
    commissionRates: user.commissionRates || { referralPercent: 0, organicPercent: 0 },
    analystProfile: user.analystProfile || { bio: "", tradingStyle: "", sebiRegNo: "" },
    createdAt: user.createdAt,
  };
}

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, referralCode } = req.body;
  // Referral code can also be passed as query param (?ref=CODE) from signup links.
  const rawRef = referralCode || req.query?.ref || "";

  if (!name || !email || !password) {
    throw new ApiError(400, "Please provide name, email, and password");
  }
  if (String(password).length < 6) {
    throw new ApiError(400, "Password must be at least 6 characters");
  }

  const existing = await User.findOne({ email: String(email).toLowerCase() });
  if (existing) throw new ApiError(409, "An account with this email already exists");

  // Public registration always creates a client. Admin/Owner accounts are not public.
  let assignedAdminId = null;
  let acquisitionSource = null;
  const normalizedRef = String(rawRef || "").trim().toUpperCase();
  if (normalizedRef) {
    const admin = await User.findOne({
      referralCode: normalizedRef,
      role: "admin",
      isActive: true,
    }).select("_id");
    if (admin) {
      assignedAdminId = admin._id;
      acquisitionSource = "referral";
    }
    // Invalid/inactive referral code does not block signup; client stays organic/unassigned.
  }

  const hashed = await bcrypt.hash(String(password), 10);
  const user = await User.create({
    name: String(name).trim(),
    email: String(email).toLowerCase().trim(),
    password: hashed,
    role: "client",
    assignedAdminId,
    acquisitionSource,
  });

  const token = signToken(user);
  res.status(201).json({ token, user: safeUser(user) });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) throw new ApiError(400, "Please provide email and password");

  const user = await User.findOne({ email: String(email).toLowerCase() }).select("+password");
  if (!user) throw new ApiError(401, "Invalid email or password");
  if (!user.isActive) throw new ApiError(403, "You are not authorized");

  const isMatch = await bcrypt.compare(String(password), user.password);
  if (!isMatch) throw new ApiError(401, "Invalid email or password");

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  const token = signToken(user);
  res.json({ token, user: safeUser(user) });
});

function keyMatches(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(expected));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Admin-only login: rejects valid client accounts. */
export const adminLogin = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) throw new ApiError(400, "Please provide email and password");

  const user = await User.findOne({ email: String(email).toLowerCase() }).select("+password");
  if (!user) throw new ApiError(401, "Invalid admin email or password");
  if (user.role !== "admin") throw new ApiError(403, "This is not an admin account. Use the client login page.");
  if (!user.isActive) throw new ApiError(403, "You are not authorized");

  const isMatch = await bcrypt.compare(String(password), user.password);
  if (!isMatch) throw new ApiError(401, "Invalid admin email or password");

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  res.json({ token: signToken(user), user: safeUser(user) });
});

/** Owner-only login: separate secret route, owner account is seeded (no public signup). */
export const ownerLogin = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) throw new ApiError(400, "Please provide email and password");

  const user = await User.findOne({ email: String(email).toLowerCase() }).select("+password");
  if (!user) throw new ApiError(401, "Invalid owner email or password");
  if (user.role !== "owner") throw new ApiError(403, "You are not authorized");
  if (!user.isActive) throw new ApiError(403, "You are not authorized");

  const isMatch = await bcrypt.compare(String(password), user.password);
  if (!isMatch) throw new ApiError(401, "Invalid owner email or password");

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  res.json({ token: signToken(user), user: safeUser(user) });
});

/** Public admin self-registration is disabled. Admins are created by Owner only. */
export const adminRegister = asyncHandler(async (_req, _res) => {
  throw new ApiError(403, "Admin self-registration is disabled. Admin accounts are created by the Owner.");
});

export const me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new ApiError(404, "User not found");
  res.json({ user: safeUser(user) });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const allowed = ["name", "phone", "tradingProfile"];
  const updates = {};
  for (const k of allowed) {
    if (req.body[k] !== undefined) updates[k] = req.body[k];
  }
  const user = await User.findByIdAndUpdate(req.user.id, { $set: updates }, { new: true, runValidators: true });
  if (!user) throw new ApiError(404, "User not found");
  res.json({ user: safeUser(user) });
});