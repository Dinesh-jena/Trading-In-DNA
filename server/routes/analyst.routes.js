import express from "express";
import { verifyToken } from "../middleware/auth.js";
import { isClient } from "../middleware/role.js";
import {
  listSuggestedAnalysts,
  selectAnalyst,
  upsertReview,
  getAnalystReviews,
  trackReferralClick,
} from "../controllers/analyst.controller.js";

const router = express.Router();

// Public: referral link click tracking (used by signup page when ?ref=CODE is present)
router.post("/referral/track/:code", trackReferralClick);
router.get("/referral/track/:code", trackReferralClick);

// Authenticated client endpoints
router.get("/suggested", verifyToken, listSuggestedAnalysts);
router.post("/select", verifyToken, isClient, selectAnalyst);
router.post("/reviews", verifyToken, isClient, upsertReview);
router.get("/:adminId/reviews", verifyToken, getAnalystReviews);

export default router;
