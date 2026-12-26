import express from "express";
import { verifyToken } from "../middleware/auth.js";
import { isOwner } from "../middleware/role.js";
import {
  getOwnerStats,
  listAdmins,
  createAdmin,
  updateAdmin,
  toggleAdminActive,
  generateAdminReferralCode,
  getAdminDetail,
  listAllClients,
  getClientDetailForOwner,
  assignClientToAdmin,
  listCommissionLedger,
  upsertCommissionLedger,
  updateCommissionStatus,
} from "../controllers/owner.controller.js";

const router = express.Router();
router.use(verifyToken, isOwner);

router.get("/stats", getOwnerStats);

router.get("/admins", listAdmins);
router.post("/admins", createAdmin);
router.get("/admins/:id", getAdminDetail);
router.patch("/admins/:id", updateAdmin);
router.patch("/admins/:id/toggle-active", toggleAdminActive);
router.post("/admins/:id/referral-code", generateAdminReferralCode);

router.get("/clients", listAllClients);
router.get("/clients/:id", getClientDetailForOwner);
router.post("/clients/:id/assign-admin", assignClientToAdmin);

router.get("/commissions", listCommissionLedger);
router.post("/commissions", upsertCommissionLedger);
router.patch("/commissions/:id/status", updateCommissionStatus);

export default router;
