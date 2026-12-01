import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/rbac.middleware.js";
import { ProposalsController } from "../proposals/proposals.controller.js";

const router: Router = Router();

router.use(authMiddleware);

router.post("/", requireRole("STARTUP"), ProposalsController.createDraft);
router.patch("/:id", requireRole("STARTUP"), ProposalsController.updateDraft);
router.post("/:id/submit", requireRole("STARTUP"), ProposalsController.submit);
router.get("/mine", requireRole("STARTUP"), ProposalsController.listMine);

router.get(
  "/opportunity/:opportunityId",
  requireRole("DEPARTMENT"),
  ProposalsController.listForOpportunity,
);
router.post(
  "/:id/evaluations",
  requireRole("DEPARTMENT"),
  ProposalsController.evaluate,
);
router.patch(
  "/:id/status",
  requireRole("DEPARTMENT"),
  ProposalsController.updateStatus,
);

export default router;
