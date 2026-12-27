import mongoose from "mongoose";

const emailOtpSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    otpHash: { type: String, required: true }, // bcrypt hash only
    purpose: { type: String, enum: ["signup", "login", "reset_password"], required: true, index: true },
    name: { type: String, default: "" }, // temp signup data
    passwordHash: { type: String, default: "" }, // temp signup/reset data (hashed)
    referralCode: { type: String, default: "" }, // temp signup data
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// MongoDB TTL: auto-delete expired OTP docs
emailOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
emailOtpSchema.index({ email: 1, purpose: 1, createdAt: -1 });

export default mongoose.model("EmailOtp", emailOtpSchema);
