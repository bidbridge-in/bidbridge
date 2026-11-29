import type { Request, Response } from "express";
import { cuidSchema, documentUploadRequestSchema } from "@bidbridge/shared";
import { DocumentsService } from "./documents.service.js";
import { AppError } from "../utils/AppError.js";
import { parseOrThrow } from "../utils/validate.js";

export class DocumentsController {
  static async createUploadUrl(req: Request, res: Response) {
    if (!req.user) {
      throw new AppError(401, "Unauthorized");
    }

    const data = parseOrThrow(documentUploadRequestSchema, req.body);
    const result = await DocumentsService.createUploadUrl(
      req.user.id,
      req.user.role,
      data,
    );

    return res.status(201).json(result);
  }

  static async listMine(req: Request, res: Response) {
    if (!req.user) {
      throw new AppError(401, "Unauthorized");
    }

    const documents = await DocumentsService.listMine(req.user.id);
    return res.status(200).json({ documents });
  }

  static async getDownloadUrl(req: Request, res: Response) {
    if (!req.user) {
      throw new AppError(401, "Unauthorized");
    }

    const id = parseOrThrow(cuidSchema, req.params.id);
    const result = await DocumentsService.getDownloadUrl(
      id,
      req.user.id,
      req.user.role,
    );

    return res.status(200).json(result);
  }

  static async remove(req: Request, res: Response) {
    if (!req.user) {
      throw new AppError(401, "Unauthorized");
    }

    const id = parseOrThrow(cuidSchema, req.params.id);
    await DocumentsService.deleteDocument(id, req.user.id);

    return res.status(200).json({ message: "Document deleted successfully" });
  }
}
