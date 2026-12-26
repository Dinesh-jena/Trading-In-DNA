import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";

/**
 * Verifies JWT AND performs a live DB check so disabled users are blocked
 * immediately on every request (instant kick-out guarantee).
 */
export async function verifyToken(req, _res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) return next(new ApiError(401, "No token, authorization denied"));

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || "dev_secret_change_me");

    // Live DB check (required): disabled/deleted users must not pass.
    const user = await User.findById(decoded.id).select("name email role isActive assignedAdminId");
    if (!user || !user.isActive) {
      return next(new ApiError(403, "You are not authorized"));
    }

    req.user = {
      id: String(user._id),
      role: user.role || "client",
      email: user.email,
      name: user.name,
      isActive: user.isActive,
      assignedAdminId: user.assignedAdminId ? String(user.assignedAdminId) : null,
    };
    next();
  } catch (err) {
    if (err?.name === "JsonWebTokenError" || err?.name === "TokenExpiredError") {
      return next(new ApiError(401, "Token is not valid"));
    }
    return next(err);
  }
}

export async function attachCurrentUser(req, _res, next) {
  try {
    if (!req.user?.id) return next(new ApiError(401, "Unauthorized"));
    const user = await User.findById(req.user.id);
    if (!user || !user.isActive) return next(new ApiError(403, "You are not authorized"));
    req.currentUser = user;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Optional auth: attaches req.user when a valid token is present.
 * Does NOT fail when token is missing/invalid (used for public endpoints that
 * can personalize when authenticated).
 */
export async function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return next();
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || "dev_secret_change_me");
    const user = await User.findById(decoded.id).select("name email role isActive assignedAdminId");
    if (!user || !user.isActive) return next();
    req.user = {
      id: String(user._id),
      role: user.role || "client",
      email: user.email,
      name: user.name,
      isActive: user.isActive,
      assignedAdminId: user.assignedAdminId ? String(user.assignedAdminId) : null,
    };
  } catch {
    // ignore invalid token for optional auth
  }
  next();
}

export default verifyToken;