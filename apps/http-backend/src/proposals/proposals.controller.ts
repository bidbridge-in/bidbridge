import type { Request, Response } from "express";
import {
  createProposalSchema,
  cuidSchema,
  submitProposalEvaluationsSchema,
  updateProposalSchema,
  updateProposalStatusSchema,
} from "@bidbridge/shared";
import { ProposalsService } from "./proposals.service.js";
import { AppError } from "../utils/AppError.js";
import { parseOrThrow } from "../utils/validate.js";

export class ProposalsController {
  static async createDraft(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const data = parseOrThrow(createProposalSchema, req.body);
    const proposal = await ProposalsService.createDraft(req.user.id, data);
    return res.status(201).json({ proposal });
  }

  static async updateDraft(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const id = parseOrThrow(cuidSchema, req.params.id);
    const data = parseOrThrow(updateProposalSchema, req.body);
    const proposal = await ProposalsService.updateDraft(id, req.user.id, data);
    return res.status(200).json({ proposal });
  }

  static async submit(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const id = parseOrThrow(cuidSchema, req.params.id);
    const proposal = await ProposalsService.submit(id, req.user.id);
    return res.status(200).json({ proposal });
  }

  static async listMine(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const proposals = await ProposalsService.listMine(req.user.id);
    return res.status(200).json({ proposals });
  }

  static async listForOpportunity(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const opportunityId = parseOrThrow(cuidSchema, req.params.opportunityId);
    const proposals = await ProposalsService.listForOpportunity(
      opportunityId,
      req.user.id,
    );
    return res.status(200).json({ proposals });
  }

  static async evaluate(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const id = parseOrThrow(cuidSchema, req.params.id);
    const data = parseOrThrow(submitProposalEvaluationsSchema, req.body);
    const evaluations = await ProposalsService.submitEvaluations(
      id,
      req.user.id,
      data,
    );
    return res.status(200).json({ evaluations });
  }

  static async updateStatus(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const id = parseOrThrow(cuidSchema, req.params.id);
    const data = parseOrThrow(updateProposalStatusSchema, req.body);
    const proposal = await ProposalsService.updateStatus(id, req.user.id, data);
    return res.status(200).json({ proposal });
  }
}
