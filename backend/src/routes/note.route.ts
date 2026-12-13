import { Router } from "express";
import { create, get, list, remove, update } from "../controllers/note.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireObjectBody } from "../middleware/validate.middleware.js";

const router = Router();
router.use(requireAuth);
router.get("/", list);
router.post("/", requireObjectBody, create);
router.get("/:id", get);
router.patch("/:id", requireObjectBody, update);
router.delete("/:id", remove);
export default router;
