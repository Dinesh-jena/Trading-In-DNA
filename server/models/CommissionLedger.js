import mongoose from "mongoose";

const commissionLedgerSchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    // Month bucket, e.g. "2026-04". Keeps monthly payout tracking simple.
    month: {
      type: String,
      required: true,
      trim: true,
      match: [/^\d{4}-\d{2}$/, "Month must be in YYYY-MM format"],
    },
    referralClientsCount: { type: Number, default: 0, min: 0 },
    organicClientsCount: { type: Number, default: 0, min: 0 },
    // Stored as the calculated payout amount for the period.
    totalAmount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ["Pending", "Paid"],
      default: "Pending",
      index: true,
    },
    notes: { type: String, trim: true, default: "", maxlength: 500 },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// One ledger row per admin per month.
commissionLedgerSchema.index({ adminId: 1, month: 1 }, { unique: true });

export default mongoose.model("CommissionLedger", commissionLedgerSchema);
