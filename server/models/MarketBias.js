import mongoose from "mongoose";

const marketBiasSchema = new mongoose.Schema(
  {
    bias: { type: String, enum: ["BULLISH", "BEARISH", "SIDEWAYS", "NO_TRADE"], required: true, default: "NO_TRADE" },
    note: { type: String, trim: true, maxlength: 500, default: "" },
    indexName: { type: String, default: "NIFTY", trim: true },
    isCurrent: { type: Boolean, default: true, index: true },
    effectiveDate: { type: Date, default: Date.now, index: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

marketBiasSchema.index({ isCurrent: 1, indexName: 1 });

export default mongoose.model("MarketBias", marketBiasSchema);
