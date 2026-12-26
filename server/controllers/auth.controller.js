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
    tradingProfile: user.tradingProfile,
    createdAt: user.createdAt,
  };
}

export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    throw new ApiError(400, "Please provide name, email, and password");
  }
  if (String(password).length < 6) {
    throw new ApiError(400, "Password must be at least 6 characters");
  }

  const existing = await User.findOne({ email: String(email).toLowerCase() });
  if (existing) throw new ApiError(409, "An account with this email already exists");

  const hashed = await bcrypt.hash(String(password), 10);
  // Public registration always creates a client. Admins are created via seed/DB.
  const user = await User.create({
    name: String(name).trim(),
    email: String(email).toLowerCase().trim(),
    password: hashed,
    role: "client",
  });

  const token = signToken(user);
  res.status(201).json({ token, user: safeUser(user) });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) throw new ApiError(400, "Please provide email and password");

  const user = await User.findOne({ email: String(email).toLowerCase() }).select("+password");
  if (!user) throw new ApiError(401, "Invalid email or password");
  if (!user.isActive) throw new ApiError(403, "Account is disabled");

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
  if (!user.isActive) throw new ApiError(403, "Account is disabled");

  const isMatch = await bcrypt.compare(String(password), user.password);
  if (!isMatch) throw new ApiError(401, "Invalid admin email or password");

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  res.json({ token: signToken(user), user: safeUser(user) });
});

/** Admin registration gated by ADMIN_REGISTER_KEY (invite key). */
export const adminRegister = asyncHandler(async (req, res) => {
  const { name, email, password, adminKey } = req.body || {};
  const expectedKey = process.env.ADMIN_REGISTER_KEY;

  if (!expectedKey) {
    throw new ApiError(403, "Admin registration is disabled. Set ADMIN_REGISTER_KEY on the server.");
  }
  if (!keyMatches(adminKey, expectedKey)) {
    throw new ApiError(403, "Invalid admin registration key");
  }
  if (!name || !email || !password) {
    throw new ApiError(400, "Please provide name, email, and password");
  }
  if (String(password).length < 6) {
    throw new ApiError(400, "Password must be at least 6 characters");
  }

  const normalizedEmail = String(email).toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) throw new ApiError(409, "An account with this email already exists");

  const hashed = await bcrypt.hash(String(password), 10);
  const user = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    password: hashed,
    role: "admin",
  });

  res.status(201).json({ token: signToken(user), user: safeUser(user) });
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