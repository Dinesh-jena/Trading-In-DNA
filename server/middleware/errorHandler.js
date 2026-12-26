import multer from "multer";
import { ApiError } from "../utils/ApiError.js";

export default function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    const message = err.code === "LIMIT_FILE_SIZE" ? "Image too large (max 5MB)" : err.message;
    return res.status(400).json({ message });
  }

  const isApiError = err instanceof ApiError;
  const status = isApiError ? err.statusCode : 500;
  const message = err.message || "Server error";

  if (!isApiError) {
    console.error("Unhandled error:", err);
  }

  res.status(status).json({
    message,
    ...(isApiError && err.details ? { details: err.details } : {}),
  });
}