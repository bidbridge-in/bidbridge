import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/rbac.middleware.js";
import { EligibilityController } from "../eligibility/eligibility.controller.js";

const router: Router = Router();

router.use(authMiddleware, requireRole("STARTUP"));

router.get("/opportunity/:opportunityId", EligibilityController.check);

export default router;
