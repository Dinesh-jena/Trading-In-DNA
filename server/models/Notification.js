import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    audience: { type: String, enum: ["USER", "ALL_CLIENTS", "ALL_ADMINS"], default: "USER", index: true },
    type: {
      type: String,
      enum: [
        "TRADE_FEEDBACK_GOOD",
        "TRADE_FEEDBACK_WARNING",
        "ADMIN_SIGNAL_NEW",
        "ADMIN_SIGNAL_CLOSED",
        "MARKET_BIAS_UPDATED",
        "ANNOUNCEMENT",
        "SYSTEM",
      ],
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    meta: {
      tradeId: { type: mongoose.Schema.Types.ObjectId, ref: "ClientTrade", default: null },
      signalId: { type: mongoose.Schema.Types.ObjectId, ref: "AdminSignal", default: null },
      biasId: { type: mongoose.Schema.Types.ObjectId, ref: "MarketBias", default: null },
      link: { type: String, default: "" },
      severity: { type: String, enum: ["info", "success", "warning", "error"], default: "info" },
    },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ audience: 1, createdAt: -1 });

export default mongoose.model("Notification", notificationSchema);
