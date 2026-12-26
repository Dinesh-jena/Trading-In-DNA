import express from "express";
import { verifyToken } from "../middleware/auth.js";
import { isAdmin } from "../middleware/role.js";
import { getCurrentBias, getBiasHistory, setBias, getTicker, getQuotes, getCandles } from "../controllers/market.controller.js";

const router = express.Router();

router.get("/ticker", getTicker);
router.get("/quotes", getQuotes);
router.get("/candles", getCandles);
router.get("/bias", getCurrentBias);
router.get("/bias/history", getBiasHistory);
router.post("/bias", verifyToken, isAdmin, setBias);

export default router;