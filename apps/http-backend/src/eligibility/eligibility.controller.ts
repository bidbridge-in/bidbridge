import type { Request, Response } from "express";
import { cuidSchema } from "@bidbridge/shared";
import { EligibilityService } from "./eligibility.service.js";
import { AppError } from "../utils/AppError.js";
import { parseOrThrow } from "../utils/validate.js";

export class EligibilityController {
  static async check(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const opportunityId = parseOrThrow(cuidSchema, req.params.opportunityId);
    const checklist = await EligibilityService.evaluateForStartup(
      opportunityId,
      req.user.id,
    );
    return res.status(200).json(checklist);
  }
}
