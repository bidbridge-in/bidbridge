import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/rbac.middleware.js";
import { OpportunitiesController } from "../opportunities/opportunities.controller.js";

const router: Router = Router();

router.use(authMiddleware);

router.get("/", OpportunitiesController.list);
router.get("/:id", OpportunitiesController.getById);
router.post("/", requireRole("DEPARTMENT"), OpportunitiesController.create);
router.patch("/:id", requireRole("DEPARTMENT"), OpportunitiesController.update);
router.put(
  "/:id/tender-doc",
  requireRole("DEPARTMENT"),
  OpportunitiesController.replaceTenderDoc,
);
router.post(
  "/:id/publish",
  requireRole("DEPARTMENT"),
  OpportunitiesController.publish,
);
router.post(
  "/:id/close",
  requireRole("DEPARTMENT"),
  OpportunitiesController.close,
);

export default router;
