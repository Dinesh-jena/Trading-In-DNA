import mongoose from "mongoose";

const chartLevelSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    symbol: { type: String, default: "NIFTY50", trim: true, uppercase: true, index: true },
    price: { type: Number, required: true },
    type: {
      type: String,
      enum: ["support", "resistance", "entry", "sl", "target", "custom"],
      default: "custom",
    },
    label: { type: String, trim: true, default: "", maxlength: 60 },
    color: { type: String, trim: true, default: "#f59e0b" },
    lineStyle: { type: String, enum: ["solid", "dashed", "dotted"], default: "solid" },
    isVisible: { type: Boolean, default: true },
    alertEnabled: { type: Boolean, default: false },
    alertTriggered: { type: Boolean, default: false },
  },
  { timestamps: true }
);

chartLevelSchema.index({ userId: 1, symbol: 1, createdAt: -1 });

export default mongoose.model("ChartLevel", chartLevelSchema);
