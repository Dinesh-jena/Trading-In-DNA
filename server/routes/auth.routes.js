import express from "express";
import { register, login, adminLogin, adminRegister, ownerLogin, me, updateProfile } from "../controllers/auth.controller.js";
import { verifyToken } from "../middleware/auth.js";

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.post("/admin/login", adminLogin);
router.post("/admin/register", adminRegister);
router.post("/owner/login", ownerLogin);
router.get("/me", verifyToken, me);
router.patch("/profile", verifyToken, updateProfile);

export default router;