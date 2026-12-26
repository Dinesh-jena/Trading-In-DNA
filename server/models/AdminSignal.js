import mongoose from "mongoose";

const adminSignalSchema = new mongoose.Schema(
  {
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    contract: { type: String, required: true, trim: true },
    indexName: { type: String, enum: ["NIFTY", "BANKNIFTY", "FINNIFTY", "SENSEX", "OTHER"], default: "NIFTY" },
    expiry: { type: String, trim: true, default: "" },
    strike: { type: Number, default: null },
    optionType: { type: String, enum: ["CE", "PE", "FUT", "EQ", ""], default: "" },
    action: { type: String, enum: ["BUY", "SELL"], required: true },
    entryPrice: { type: Number, required: true, min: 0 },
    stopLoss: { type: Number, required: true, min: 0 },
    target1: { type: Number, required: true, min: 0 },
    target2: { type: Number, default: null },
    exitPrice: { type: Number, default: null },
    logicRemarks: { type: String, trim: true, maxlength: 1000, default: "" },
    status: { type: String, enum: ["ACTIVE", "TARGET_HIT", "SL_HIT", "CLOSED"], default: "ACTIVE", index: true },
    resultType: { type: String, enum: ["WIN", "LOSS", "BREAKEVEN", "PENDING"], default: "PENDING" },
    points: { type: Number, default: 0 },
    winPoints: { type: Number, default: 0 },
    lossPoints: { type: Number, default: 0 },
    proofImageUrl: { type: String, default: "" },
    proofPublicId: { type: String, default: "" },
    proofNote: { type: String, default: "" },
    publishedAt: { type: Date, default: Date.now },
    closedAt: { type: Date, default: null },
    notifiedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

adminSignalSchema.index({ status: 1, publishedAt: -1 });
adminSignalSchema.index({ createdAt: -1 });

export default mongoose.model("AdminSignal", adminSignalSchema);
