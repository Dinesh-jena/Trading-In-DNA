import mongoose from "mongoose";

const journalSettingSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["MISTAKE_TAG", "DAILY_RULE", "ANNOUNCEMENT", "STRATEGY_TAG"],
      required: true,
      index: true,
    },
    label: { type: String, required: true, trim: true, maxlength: 120 },
    value: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, maxlength: 1000, default: "" },
    config: {
      maxTradesPerDay: { type: Number, default: null },
      maxLossPerDay: { type: Number, default: null },
      minRiskReward: { type: Number, default: null },
      requireStopLoss: { type: Boolean, default: null },
    },
    isActive: { type: Boolean, default: true },
    priority: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

journalSettingSchema.index({ type: 1, isActive: 1, priority: -1 });

export default mongoose.model("JournalSetting", journalSettingSchema);
