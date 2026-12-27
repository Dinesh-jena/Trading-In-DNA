import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please provide a valid email"],
      index: true,
    },
    password: {
      type: String,
      required: false, // optional for Google/Gmail-OTP clients
      minlength: 6,
      select: false,
      default: null,
    },
    role: {
      type: String,
      enum: ["owner", "admin", "client"],
      default: "client",
      index: true,
    },
    isActive: { type: Boolean, default: true, index: true },
    avatarUrl: { type: String, default: "" },
    avatar: { type: String, default: "" }, // Google profile picture (optional)
    phone: { type: String, trim: true, default: "" },
    googleId: { type: String, trim: true, default: "", index: true },
    isEmailVerified: { type: Boolean, default: false },
    authProvider: {
      type: String,
      enum: ["local", "google", "gmail_otp", "both"],
      default: "local",
    },
    authMethods: {
      type: [String],
      enum: ["password", "google", "gmail_otp"],
      default: [],
    },
    lastLoginAt: { type: Date, default: null },
    tradingProfile: {
      dailyMaxLoss: { type: Number, default: 0 },
      dailyMaxTrades: { type: Number, default: 0 },
      defaultBrokeragePerOrder: { type: Number, default: 20 },
      defaultRiskReward: { type: Number, default: 2 },
    },

    // --- 3-panel hierarchy (Owner -> Admin -> Client) ---
    // For clients: the admin (research analyst) they are assigned/following.
    assignedAdminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    // How the client was acquired by the assigned admin.
    acquisitionSource: {
      type: String,
      enum: ["referral", "organic"],
      default: null,
    },
    // For admins: unique referral code used in shareable signup links.
    // NOTE: do not store `null` (breaks unique index). Omit the field when not set.
    referralCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: undefined,
    },
    referralClicks: { type: Number, default: 0, min: 0 },
    // Per-admin commission rates (set by owner).
    commissionRates: {
      referralPercent: { type: Number, default: 0, min: 0 },
      organicPercent: { type: Number, default: 0, min: 0 },
    },
    // Public analyst profile shown on client suggestion cards.
    analystProfile: {
      bio: { type: String, trim: true, default: "", maxlength: 500 },
      tradingStyle: { type: String, trim: true, default: "", maxlength: 120 },
      sebiRegNo: { type: String, trim: true, default: "", maxlength: 60 },
    },
  },
  { timestamps: true }
);

// Unique referral code for admins only when present (avoids null-duplicate issues).
userSchema.index(
  { referralCode: 1 },
  { unique: true, partialFilterExpression: { referralCode: { $type: "string" } } }
);

userSchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

export default mongoose.model("User", userSchema);
