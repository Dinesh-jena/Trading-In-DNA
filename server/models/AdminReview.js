import mongoose from "mongoose";

const adminReviewSchema = new mongoose.Schema(
  {
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    comment: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1000,
    },
  },
  { timestamps: true }
);

// One review per client per admin (client can edit their own review).
adminReviewSchema.index({ clientId: 1, adminId: 1 }, { unique: true });

export default mongoose.model("AdminReview", adminReviewSchema);
