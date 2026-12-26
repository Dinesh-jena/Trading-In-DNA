import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";

export function verifyToken(req, _res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) return next(new ApiError(401, "No token, authorization denied"));

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || "dev_secret_change_me");
    req.user = { id: decoded.id, role: decoded.role || "client", email: decoded.email, name: decoded.name };
    next();
  } catch (_err) {
    return next(new ApiError(401, "Token is not valid"));
  }
}

export async function attachCurrentUser(req, _res, next) {
  try {
    if (!req.user?.id) return next(new ApiError(401, "Unauthorized"));
    const user = await User.findById(req.user.id);
    if (!user || !user.isActive) return next(new ApiError(401, "User not found or inactive"));
    req.currentUser = user;
    next();
  } catch (err) {
    next(err);
  }
}

export default verifyToken;