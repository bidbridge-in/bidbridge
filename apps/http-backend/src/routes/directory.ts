import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/rbac.middleware.js";
import { DirectoryController } from "../directory/directory.controller.js";

const router: Router = Router();

router.use(authMiddleware, requireRole("DEPARTMENT", "ADMIN"));

router.get("/", DirectoryController.list);

export default router;
