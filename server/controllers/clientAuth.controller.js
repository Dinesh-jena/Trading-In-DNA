import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import EmailOtp from "../models/EmailOtp.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { sendGmailOtp } from "../services/emailService.js";

function normalizeEmail(email) { return String(email || "").trim().toLowerCase(); }
function isGmail(email) { return /^[a-zA-Z0-9._%+-]+@gmail\.com$/.test(normalizeEmail(email)); }
function isStrongPassword(pw) { return /^(?=.*[A-Z])(?=.*\d).{8,}$/.test(String(pw || "")); }

function signToken(user) {
  return jwt.sign(
    { id: user._id, email: user.email, name: user.name, role: user.role || "client" },
    process.env.JWT_SECRET || "dev_secret_change_me",
    { expiresIn: "7d" }
  );
}

function safeUser(user) {
  return {
    id: user._id, name: user.name, email: user.email, role: user.role || "client",
    phone: user.phone || "", avatar: user.avatar || user.avatarUrl || "",
    isEmailVerified: !!user.isEmailVerified, isActive: user.isActive !== false,
    authProvider: user.authProvider || "local",
    authMethods: Array.isArray(user.authMethods) ? user.authMethods : [],
    tradingProfile: user.tradingProfile,
    assignedAdminId: user.assignedAdminId || null,
    acquisitionSource: user.acquisitionSource || null,
    referralCode: user.referralCode || null,
    commissionRates: user.commissionRates || { referralPercent: 0, organicPercent: 0 },
    analystProfile: user.analystProfile || { bio: "", tradingStyle: "", sebiRegNo: "" },
    createdAt: user.createdAt,
  };
}

function makeOtp() { return String(crypto.randomInt(0, 1000000)).padStart(6, "0"); }

async function resolveReferral(referralCode, req) {
  const raw = String(referralCode || req.query?.ref || req.body?.ref || "").trim().toUpperCase();
  if (!raw) return { assignedAdminId: null, acquisitionSource: null, referralCode: "" };
  const admin = await User.findOne({ referralCode: raw, role: "admin", isActive: true }).select("_id");
  if (admin) return { assignedAdminId: admin._id, acquisitionSource: "referral", referralCode: raw };
  return { assignedAdminId: null, acquisitionSource: null, referralCode: "" }; // invalid ref should not block
}

function ensureClientRoleForGoogle(user) {
  if (!user) return;
  if (user.role !== "client") throw new ApiError(403, "This Google account is linked to an admin/owner account. Use the correct portal login.");
  if (!user.isActive) throw new ApiError(403, "You are not authorized");
}

function ensureClientAccount(user, emailForMsg = "this Gmail") {
  if (!user) throw new ApiError(404, `No client account found for ${emailForMsg}. Please create an account.`);
  if (user.role !== "client") throw new ApiError(403, "This email belongs to an admin/owner account. Use the correct portal.");
  if (!user.isActive) throw new ApiError(403, "You are not authorized");
}

function mergeAuthMethods(user, method) {
  const set = new Set([...(user.authMethods || []), method].filter(Boolean));
  user.authMethods = [...set];
  if (set.has("google") && set.has("password")) user.authProvider = "both";
  else if (set.has("google") && set.has("gmail_otp")) user.authProvider = "both";
  else if (set.has("google")) user.authProvider = "google";
  else if (set.has("gmail_otp")) user.authProvider = "gmail_otp";
  else if (set.has("password")) user.authProvider = "local";
}

async function createOtpRecord({ email, purpose, name, referralCode, passwordHash = "" }) {
  const otp = makeOtp();
  const otpHash = await bcrypt.hash(otp, 10);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
  await EmailOtp.updateMany({ email, purpose, consumedAt: null }, { $set: { consumedAt: new Date() } });
  await EmailOtp.create({ email, otpHash, purpose, name: String(name || "").trim(), referralCode: String(referralCode || "").trim().toUpperCase(), passwordHash: passwordHash || "", attempts: 0, expiresAt });
  return otp;
}

async function getValidOtpRecord({ email, purpose, otp }) {
  const record = await EmailOtp.findOne({ email, purpose, consumedAt: null, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 });
  if (!record) throw new ApiError(400, "OTP expired or not found. Please request a new code.");
  if (record.attempts >= 5) {
    record.consumedAt = new Date();
    await record.save();
    throw new ApiError(429, "Too many invalid attempts. Please request a new OTP.");
  }
  const ok = await bcrypt.compare(String(otp), record.otpHash);
  if (!ok) {
    record.attempts += 1;
    await record.save();
    const left = Math.max(0, 5 - record.attempts);
    throw new ApiError(400, `Invalid OTP. Attempts left: ${left}`);
  }
  return record;
}

// ---------- OTP (signup/login) - kept compatible with existing frontend ----------
export const sendClientOtp = asyncHandler(async (req, res) => {
  const { email, purpose = "signup", name = "", referralCode = "", password = "" } = req.body;
  const normalizedEmail = normalizeEmail(email);
  if (!isGmail(normalizedEmail)) throw new ApiError(400, "Only verified @gmail.com accounts are allowed.");
  if (!["signup", "login"].includes(purpose)) throw new ApiError(400, "Invalid OTP purpose");

  const existing = await User.findOne({ email: normalizedEmail }).select("role isEmailVerified isActive name");
  let passwordHash = "";
  if (purpose === "signup") {
    if (existing && existing.role !== "client") throw new ApiError(403, "This email is already used by an admin/owner account.");
    if (existing) throw new ApiError(409, "An account with this Gmail already exists. Please login.");
    if (!String(name || "").trim()) throw new ApiError(400, "Name is required for signup");
    // Password is optional in old flow but supported now. If provided, validate it.
    if (password) {
      if (!isStrongPassword(password)) throw new ApiError(400, "Password must be at least 8 characters and include 1 uppercase letter and 1 number.");
      passwordHash = await bcrypt.hash(String(password), 10);
    }
  } else {
    ensureClientAccount(existing, "this Gmail");
  }

  const otp = await createOtpRecord({ email: normalizedEmail, purpose, name, referralCode: referralCode || req.query?.ref || "", passwordHash });
  await sendGmailOtp({ to: normalizedEmail, code: otp, purpose, name: name || existing?.name || "Trader" });
  res.json({ message: "Verification code sent to your Gmail inbox.", email: normalizedEmail, expiresInMinutes: 5 });
});

export const verifyClientOtp = asyncHandler(async (req, res) => {
  const { email, purpose = "signup", otp = "", name = "", referralCode = "" } = req.body;
  const normalizedEmail = normalizeEmail(email);
  if (!isGmail(normalizedEmail)) throw new ApiError(400, "Only verified @gmail.com accounts are allowed.");
  if (!/^\d{6}$/.test(String(otp))) throw new ApiError(400, "Enter a valid 6-digit OTP.");
  if (!["signup", "login"].includes(purpose)) throw new ApiError(400, "Invalid OTP purpose");

  const record = await getValidOtpRecord({ email: normalizedEmail, purpose, otp });
  let user = await User.findOne({ email: normalizedEmail }).select("+password");

  if (purpose === "signup") {
    if (user && user.role !== "client") throw new ApiError(403, "This email is already used by an admin/owner account.");
    if (user) throw new ApiError(409, "An account with this Gmail already exists. Please login.");
    const finalName = String(name || record.name || "").trim();
    if (!finalName) throw new ApiError(400, "Name is required");
    const ref = await resolveReferral(referralCode || record.referralCode, req);
    const methods = [];
    if (record.passwordHash) methods.push("password");
    methods.push("gmail_otp");
    user = await User.create({
      name: finalName,
      email: normalizedEmail,
      password: record.passwordHash || null,
      role: "client",
      isEmailVerified: true,
      authProvider: record.passwordHash ? "local" : "gmail_otp",
      authMethods: [...new Set(methods)],
      assignedAdminId: ref.assignedAdminId,
      acquisitionSource: ref.acquisitionSource,
    });
  } else {
    ensureClientAccount(user, "this Gmail");
    user.isEmailVerified = true;
    mergeAuthMethods(user, "gmail_otp");
    user.lastLoginAt = new Date();
    await user.save({ validateBeforeSave: false });
  }

  record.consumedAt = new Date();
  await record.save();
  res.json({ token: signToken(user), user: safeUser(user) });
});

// ---------- Password login (client only) ----------
export const clientPasswordLogin = asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = String(req.body.password || "");
  if (!isGmail(email)) throw new ApiError(400, "Only verified @gmail.com accounts are allowed.");
  if (!password) throw new ApiError(400, "Password is required.");

  const user = await User.findOne({ email }).select("+password");
  if (!user) throw new ApiError(401, "Invalid email or password.");
  if (user.role !== "client") throw new ApiError(403, "This email belongs to an admin/owner account. Use the correct portal.");
  if (!user.isActive) throw new ApiError(403, "You are not authorized");
  if (!user.isEmailVerified) throw new ApiError(403, "Please verify your Gmail first.");
  if (!user.password) {
    throw new ApiError(400, "Is account par password set nahi hai — Continue with Google ya Gmail Verification Code se login karein.");
  }

  const ok = await bcrypt.compare(password, user.password);
  if (!ok) throw new ApiError(401, "Invalid email or password.");

  mergeAuthMethods(user, "password");
  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });
  res.json({ token: signToken(user), user: safeUser(user) });
});

// ---------- Forgot / Set password (client only, Gmail OTP) ----------
export const sendResetPasswordOtp = asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  if (!isGmail(email)) throw new ApiError(400, "Only verified @gmail.com accounts are allowed.");
  const user = await User.findOne({ email }).select("name role isActive").lean();
  ensureClientAccount(user, "this Gmail");

  const otp = await createOtpRecord({ email, purpose: "reset_password", name: user.name || "Trader" });
  await sendGmailOtp({ to: email, code: otp, purpose: "login", name: user.name || "Trader" }); // reuse template
  res.json({ message: "Password reset code sent to your Gmail inbox.", email, expiresInMinutes: 5 });
});

export const confirmResetPasswordOtp = asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const otp = String(req.body.otp || "");
  const newPassword = String(req.body.newPassword || "");
  if (!isGmail(email)) throw new ApiError(400, "Only verified @gmail.com accounts are allowed.");
  if (!/^\d{6}$/.test(otp)) throw new ApiError(400, "Enter a valid 6-digit OTP.");
  if (!isStrongPassword(newPassword)) throw new ApiError(400, "Password must be at least 8 characters and include 1 uppercase letter and 1 number.");

  const user = await User.findOne({ email }).select("+password role isActive name");
  ensureClientAccount(user, "this Gmail");

  const record = await getValidOtpRecord({ email, purpose: "reset_password", otp });
  user.password = await bcrypt.hash(newPassword, 10);
  user.isEmailVerified = true;
  mergeAuthMethods(user, "password");
  await user.save({ validateBeforeSave: false });

  record.consumedAt = new Date();
  await record.save();
  res.json({ message: "Password updated successfully. You can now login with your new password." });
});

// ---------- Google OAuth (client only, account linking) ----------
export const googleClientAuth = asyncHandler(async (req, res) => {
  const { credential, referralCode = "" } = req.body;
  if (!credential) throw new ApiError(400, "Google credential is required");
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new ApiError(500, "GOOGLE_CLIENT_ID is not configured");

  let OAuth2Client;
  try { ({ OAuth2Client } = await import("google-auth-library")); }
  catch { throw new ApiError(500, "google-auth-library is not installed on server. Run npm install in server."); }

  const client = new OAuth2Client(clientId);
  const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
  const payload = ticket.getPayload();
  const email = normalizeEmail(payload?.email);
  const emailVerified = !!payload?.email_verified;
  const googleId = String(payload?.sub || "");
  const name = String(payload?.name || "Trader").trim();
  const avatar = String(payload?.picture || "");

  if (!emailVerified || !isGmail(email)) {
    throw new ApiError(400, "Only verified @gmail.com accounts are allowed.");
  }

  let user = await User.findOne({ email }).select("+password");
  if (user) {
    ensureClientRoleForGoogle(user);
    user.googleId = user.googleId || googleId;
    user.avatar = avatar || user.avatar || "";
    user.avatarUrl = user.avatarUrl || avatar || "";
    user.isEmailVerified = true;
    mergeAuthMethods(user, "google");
    if (!user.name) user.name = name;
    user.lastLoginAt = new Date();
    await user.save({ validateBeforeSave: false });
  } else {
    const ref = await resolveReferral(referralCode, req);
    user = await User.create({
      name,
      email,
      password: null,
      role: "client",
      googleId,
      avatar,
      avatarUrl: avatar,
      isEmailVerified: true,
      authProvider: "google",
      authMethods: ["google"],
      assignedAdminId: ref.assignedAdminId,
      acquisitionSource: ref.acquisitionSource,
    });
  }

  res.json({ token: signToken(user), user: safeUser(user) });
});
