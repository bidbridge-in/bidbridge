import type { Request, Response } from "express";
import { cuidSchema, triggerTenderAnalysisSchema } from "@bidbridge/shared";
import { AnalysisService } from "./analysis.service.js";
import { AppError } from "../utils/AppError.js";
import { parseOrThrow } from "../utils/validate.js";

export class AnalysisController {
  static async trigger(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");

    const { opportunityId, forceRegenerate } = parseOrThrow(
      triggerTenderAnalysisSchema,
      {
        opportunityId: req.params.opportunityId,
        forceRegenerate: req.body?.forceRegenerate ?? false,
      },
    );

    const result = await AnalysisService.triggerTenderAnalysis(
      opportunityId,
      req.user.id,
      req.user.role,
      forceRegenerate,
    );

    return res.status(result.cached ? 200 : 202).json(result);
  }

  static async get(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const opportunityId = parseOrThrow(cuidSchema, req.params.opportunityId);
    const result = await AnalysisService.getTenderAnalysis(
      opportunityId,
      req.user.id,
      req.user.role,
    );
    return res.status(200).json(result);
  }
}
