import express from "express";
import { verifyToken } from "../middleware/auth.js";
import { isClient } from "../middleware/role.js";
import {
  listChartLevels,
  createChartLevel,
  updateChartLevel,
  deleteChartLevel,
} from "../controllers/chartLevel.controller.js";

const router = express.Router();
router.use(verifyToken, isClient);

router.get("/", listChartLevels);
router.post("/", createChartLevel);
router.patch("/:id", updateChartLevel);
router.delete("/:id", deleteChartLevel);

export default router;
