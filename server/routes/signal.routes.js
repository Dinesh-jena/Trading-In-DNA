import express from "express";
import { verifyToken } from "../middleware/auth.js";
import { isAdmin } from "../middleware/role.js";
import { uploadProofImage } from "../middleware/upload.js";
import {
  createSignal,
  getActiveSignals,
  getCompletedSignals,
  getSignalPerformance,
  getSignalsOverview,
  closeSignal,
  uploadSignalProof,
} from "../controllers/signal.controller.js";

const router = express.Router();

// Read endpoints (authenticated users)
router.get("/active", verifyToken, getActiveSignals);
router.get("/completed", verifyToken, getCompletedSignals);
router.get("/performance", verifyToken, getSignalPerformance);
router.get("/overview", verifyToken, getSignalsOverview);

// Admin controls
router.post("/", verifyToken, isAdmin, createSignal);
router.patch("/:id/close", verifyToken, isAdmin, closeSignal);
router.post("/:id/proof", verifyToken, isAdmin, uploadProofImage.single("proof"), uploadSignalProof);

export default router;