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
      required: [true, "Password is required"],
      minlength: 6,
      select: false,
    },
    role: {
      type: String,
      enum: ["admin", "client"],
      default: "client",
      index: true,
    },
    isActive: { type: Boolean, default: true },
    avatarUrl: { type: String, default: "" },
    phone: { type: String, trim: true, default: "" },
    lastLoginAt: { type: Date, default: null },
    tradingProfile: {
      dailyMaxLoss: { type: Number, default: 0 },
      dailyMaxTrades: { type: Number, default: 0 },
      defaultBrokeragePerOrder: { type: Number, default: 20 },
      defaultRiskReward: { type: Number, default: 2 },
    },
  },
  { timestamps: true }
);

userSchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

export default mongoose.model("User", userSchema);
