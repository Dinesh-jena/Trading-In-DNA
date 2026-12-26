import mongoose from "mongoose";

const habitRuleSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    label: { type: String, required: true, trim: true },
    category: { type: String, enum: ["GOOD", "BAD"], required: true },
    description: { type: String, default: "" },
    ruleType: {
      type: String,
      enum: [
        "STOP_LOSS_DISCIPLINE",
        "RISK_REWARD_CONSISTENCY",
        "OVERTRADING",
        "REVENGE_TRADING",
        "DAILY_MAX_LOSS",
        "DAILY_MAX_TRADES",
        "EARLY_EXIT",
        "FOMO_ENTRY",
        "RULE_FOLLOWED_RATE",
        "CUSTOM",
      ],
      required: true,
    },
    threshold: { type: Number, default: 0 },
    comparison: { type: String, enum: ["GT", "GTE", "LT", "LTE", "EQ", ""], default: "" },
    weight: { type: Number, default: 1, min: 0 },
    isActive: { type: Boolean, default: true },
    severity: { type: String, enum: ["INFO", "WARNING", "CRITICAL", ""], default: "" },
    suggestion: { type: String, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

export default mongoose.model("HabitRule", habitRuleSchema);
