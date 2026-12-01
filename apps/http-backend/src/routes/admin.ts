import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/rbac.middleware.js";
import { AdminController } from "../admin/admin.controller.js";

const router: Router = Router();

router.use(authMiddleware, requireRole("ADMIN"));

router.get("/users", AdminController.listUsers);
router.patch("/users/:id/role", AdminController.updateUserRole);
router.patch("/users/:id/status", AdminController.updateUserStatus);
router.get("/audit-logs", AdminController.listAuditLogs);

router.get("/jurisdiction-rules", AdminController.listJurisdictionRules);
router.post("/jurisdiction-rules", AdminController.createJurisdictionRule);
router.patch("/jurisdiction-rules/:id", AdminController.updateJurisdictionRule);

export default router;
