import { Router } from "express";
import { login, logout, logoutAll, me, refresh, register } from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireObjectBody } from "../middleware/validate.middleware.js";

const router = Router();
router.post("/register", requireObjectBody, register);
router.post("/login", requireObjectBody, login);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.post("/logout-all", requireAuth, logoutAll);
router.get("/me", requireAuth, me);
export default router;
