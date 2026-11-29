import type { Request, Response } from "express";
import {
  departmentProfileSchema,
  startupProfileSchema,
} from "@bidbridge/shared";
import { ProfilesService } from "./profiles.service.js";
import { AppError } from "../utils/AppError.js";
import { parseOrThrow } from "../utils/validate.js";

export class ProfilesController {
  static async getMe(req: Request, res: Response) {
    if (!req.user) {
      throw new AppError(401, "Unauthorized");
    }

    const result = await ProfilesService.getMyProfile(
      req.user.id,
      req.user.role,
    );
    return res.status(200).json(result);
  }

  static async upsertStartup(req: Request, res: Response) {
    if (!req.user) {
      throw new AppError(401, "Unauthorized");
    }

    const data = parseOrThrow(startupProfileSchema, req.body);
    const profile = await ProfilesService.upsertStartupProfile(
      req.user.id,
      data,
    );

    return res.status(200).json({
      message: "Startup profile saved",
      profile,
    });
  }

  static async upsertDepartment(req: Request, res: Response) {
    if (!req.user) {
      throw new AppError(401, "Unauthorized");
    }

    const data = parseOrThrow(departmentProfileSchema, req.body);
    const profile = await ProfilesService.upsertDepartmentProfile(
      req.user.id,
      data,
    );

    return res.status(200).json({
      message: "Department profile saved",
      profile,
    });
  }
}
