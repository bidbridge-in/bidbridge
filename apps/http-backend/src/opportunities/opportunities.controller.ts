import type { Request, Response } from "express";
import {
  attachOpportunityTenderDocSchema,
  createOpportunitySchema,
  cuidSchema,
  opportunitySearchQuerySchema,
  updateOpportunitySchema,
} from "@bidbridge/shared";
import { OpportunitiesService } from "./opportunities.service.js";
import { AppError } from "../utils/AppError.js";
import { parseOrThrow } from "../utils/validate.js";

export class OpportunitiesController {
  static async create(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const data = parseOrThrow(createOpportunitySchema, req.body);
    const opportunity = await OpportunitiesService.create(req.user.id, data);
    return res.status(201).json({ opportunity });
  }

  static async list(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const query = parseOrThrow(opportunitySearchQuerySchema, req.query);
    const mine = req.query.mine === "true";
    const result = await OpportunitiesService.list(req.user.id, req.user.role, {
      ...query,
      mine,
    });
    return res.status(200).json(result);
  }

  static async getById(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const id = parseOrThrow(cuidSchema, req.params.id);
    const opportunity = await OpportunitiesService.getById(
      id,
      req.user.id,
      req.user.role,
    );
    return res.status(200).json({ opportunity });
  }

  static async update(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const id = parseOrThrow(cuidSchema, req.params.id);
    const data = parseOrThrow(updateOpportunitySchema, req.body);
    const opportunity = await OpportunitiesService.update(
      id,
      req.user.id,
      data,
    );
    return res.status(200).json({ opportunity });
  }

  static async replaceTenderDoc(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const id = parseOrThrow(cuidSchema, req.params.id);
    const { documentId } = parseOrThrow(
      attachOpportunityTenderDocSchema,
      req.body,
    );
    const opportunity = await OpportunitiesService.update(id, req.user.id, {
      tenderDocId: documentId,
    });
    return res.status(200).json({ opportunity });
  }

  static async publish(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const id = parseOrThrow(cuidSchema, req.params.id);
    const opportunity = await OpportunitiesService.publish(id, req.user.id);
    return res.status(200).json({ opportunity });
  }

  static async close(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const id = parseOrThrow(cuidSchema, req.params.id);
    const opportunity = await OpportunitiesService.close(id, req.user.id);
    return res.status(200).json({ opportunity });
  }
}
