import express from "express";
import { verifyToken } from "../middleware/auth.js";
import { isClient } from "../middleware/role.js";
import {
  createTrade,
  listTrades,
  getTrade,
  updateTrade,
  deleteTrade,
  getJournalSummary,
  getMyHabits,
} from "../controllers/journal.controller.js";
import { analyzeMyTrades } from "../controllers/aiAnalysis.controller.js";

const router = express.Router();

router.use(verifyToken, isClient);

router.get("/summary", getJournalSummary);
router.get("/habits", getMyHabits);
router.post("/ai-analysis", analyzeMyTrades);
router.post("/", createTrade);
router.get("/", listTrades);
router.get("/:id", getTrade);
router.put("/:id", updateTrade);
router.delete("/:id", deleteTrade);

export default router;