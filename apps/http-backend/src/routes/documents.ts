import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { DocumentsController } from "../documents/documents.controller.js";

const router: Router = Router();

router.use(authMiddleware);

router.post("/upload-url", DocumentsController.createUploadUrl);
router.get("/mine", DocumentsController.listMine);
router.get("/:id/download-url", DocumentsController.getDownloadUrl);
router.delete("/:id", DocumentsController.remove);

export default router;
