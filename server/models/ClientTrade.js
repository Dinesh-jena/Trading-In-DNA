import mongoose from "mongoose";

const clientTradeSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tradeDate: { type: Date, required: true, index: true },
    instrument: { type: String, required: true, trim: true },
    indexName: { type: String, enum: ["NIFTY", "BANKNIFTY", "FINNIFTY", "SENSEX", "OTHER"], default: "NIFTY" },
    segment: { type: String, enum: ["F&O", "EQUITY", "OTHER"], default: "F&O" },
    tradeType: { type: String, enum: ["BUY", "SELL"], required: true },
    lots: { type: Number, default: 0, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    entryPrice: { type: Number, required: true, min: 0 },
    exitPrice: { type: Number, required: true, min: 0 },
    stopLoss: { type: Number, default: null },
    target: { type: Number, default: null },
    chargesMode: { type: String, enum: ["AUTO", "MANUAL"], default: "MANUAL" },
    brokerage: { type: Number, default: 0, min: 0 },
    stt: { type: Number, default: 0, min: 0 },
    exchangeCharges: { type: Number, default: 0, min: 0 },
    gst: { type: Number, default: 0, min: 0 },
    sebiCharges: { type: Number, default: 0, min: 0 },
    stampDuty: { type: Number, default: 0, min: 0 },
    totalCharges: { type: Number, default: 0, min: 0 },
    grossPnl: { type: Number, default: 0 },
    netPnl: { type: Number, default: 0 },
    pnlPercent: { type: Number, default: 0 },
    riskRewardRatio: { type: Number, default: 0 },
    pointsCaptured: { type: Number, default: 0 },
    outcome: { type: String, enum: ["WIN", "LOSS", "BREAKEVEN"], default: "BREAKEVEN" },
    strategyTag: { type: String, trim: true, default: "" },
    emotionTag: {
      type: String,
      enum: ["RULE_FOLLOWED", "FOMO", "REVENGE_TRADE", "OVERTRADING", "GREED", "FEAR", "IMPATIENCE", "HESITATION", "OTHER", ""],
      default: "",
    },
    emotionTags: {
      type: [String],
      enum: ["RULE_FOLLOWED", "FOMO", "REVENGE_TRADE", "OVERTRADING", "GREED", "FEAR", "IMPATIENCE", "HESITATION", "OTHER"],
      default: [],
    },
    setupQuality: { type: String, enum: ["A", "B", "C", ""], default: "" },
    followedStopLoss: { type: Boolean, default: null },
    followedPlan: { type: Boolean, default: null },
    notes: { type: String, trim: true, maxlength: 1000, default: "" },
    screenshotUrl: { type: String, default: "" },
    feedbackGenerated: { type: Boolean, default: false },
  },
  { timestamps: true }
);

clientTradeSchema.index({ user: 1, tradeDate: -1 });
clientTradeSchema.index({ user: 1, outcome: 1 });
clientTradeSchema.index({ user: 1, emotionTag: 1 });

export default mongoose.model("ClientTrade", clientTradeSchema);
