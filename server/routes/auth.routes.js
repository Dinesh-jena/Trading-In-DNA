import express from "express";
import { register, login, adminLogin, adminRegister, ownerLogin, me, updateProfile } from "../controllers/auth.controller.js";
import {
  sendClientOtp,
  verifyClientOtp,
  googleClientAuth,
  clientPasswordLogin,
  sendResetPasswordOtp,
  confirmResetPasswordOtp,
} from "../controllers/clientAuth.controller.js";
import { verifyToken } from "../middleware/auth.js";
import { simpleRateLimit } from "../middleware/rateLimitSimple.js";

const router = express.Router();

const otpSendLimiter = simpleRateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyFn: (req) => {
    const email = String(req.body?.email || "").toLowerCase().trim();
    return `otp-send:${req.ip}:${email}`;
  },
  message: "Too many OTP requests. Please wait 15 minutes before trying again.",
});
const otpVerifyLimiter = simpleRateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  keyFn: (req) => {
    const email = String(req.body?.email || "").toLowerCase().trim();
    return `otp-verify:${req.ip}:${email}`;
  },
  message: "Too many verification attempts. Please try again later.",
});

router.post("/register", register); // legacy client register (kept)
router.post("/login", login);       // legacy login (kept)
router.post("/admin/login", adminLogin);
router.post("/admin/register", adminRegister);
router.post("/owner/login", ownerLogin);
router.get("/me", verifyToken, me);
router.patch("/profile", verifyToken, updateProfile);

// Client verified Gmail auth (free): Google OAuth + Gmail OTP + Password
// Existing endpoints (kept for current frontend)
router.post("/google", googleClientAuth);
router.post("/send-otp", otpSendLimiter, sendClientOtp);
router.post("/verify-otp", otpVerifyLimiter, verifyClientOtp);

// Requested client-only endpoints
router.post("/client/google", googleClientAuth);
router.post("/client/signup/send-otp", otpSendLimiter, sendClientOtp);
router.post("/client/signup/verify-otp", otpVerifyLimiter, verifyClientOtp);
router.post("/client/login/password", otpVerifyLimiter, clientPasswordLogin);
router.post("/client/login/send-otp", otpSendLimiter, sendClientOtp);
router.post("/client/login/verify-otp", otpVerifyLimiter, verifyClientOtp);
router.post("/client/reset-password/send-otp", otpSendLimiter, sendResetPasswordOtp);
router.post("/client/reset-password/confirm", otpVerifyLimiter, confirmResetPasswordOtp);

export default router;
