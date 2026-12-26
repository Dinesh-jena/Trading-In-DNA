import express from "express";
import { verifyToken } from "../middleware/auth.js";
import { isAdmin } from "../middleware/role.js";
import {
  getDashboardStats,
  getClientsOverview,
  getClientDetail,
  listJournalSettings,
  createJournalSetting,
  updateJournalSetting,
  deleteJournalSetting,
  getMyReferralStats,
} from "../controllers/admin.controller.js";

const router = express.Router();
router.use(verifyToken, isAdmin);

router.get("/stats", getDashboardStats);
router.get("/clients", getClientsOverview);
router.get("/clients/:id", getClientDetail);
router.get("/referral-stats", getMyReferralStats);

router.get("/journal-settings", listJournalSettings);
router.post("/journal-settings", createJournalSetting);
router.put("/journal-settings/:id", updateJournalSetting);
router.delete("/journal-settings/:id", deleteJournalSetting);

export default router;