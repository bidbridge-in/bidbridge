import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/rbac.middleware.js";
import { ProfilesController } from "../profiles/profiles.controller.js";

const router: Router = Router();

router.use(authMiddleware);

router.get("/me", ProfilesController.getMe);
router.put("/startup", requireRole("STARTUP"), ProfilesController.upsertStartup);
router.put(
  "/department",
  requireRole("DEPARTMENT"),
  ProfilesController.upsertDepartment,
);

export default router;
