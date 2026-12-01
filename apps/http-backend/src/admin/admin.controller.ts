import type { Request, Response } from "express";
import {
  adminUpdateUserRoleSchema,
  adminUpdateUserStatusSchema,
  auditLogQuerySchema,
  cuidSchema,
  jurisdictionRuleSchema,
  paginationQuerySchema,
  updateJurisdictionRuleSchema,
} from "@bidbridge/shared";
import { AdminService } from "./admin.service.js";
import { AppError } from "../utils/AppError.js";
import { parseOrThrow } from "../utils/validate.js";

export class AdminController {
  static async listUsers(req: Request, res: Response) {
    const query = parseOrThrow(paginationQuerySchema, req.query);
    const result = await AdminService.listUsers(query);
    return res.status(200).json(result);
  }

  static async updateUserRole(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const id = parseOrThrow(cuidSchema, req.params.id);
    const { role } = parseOrThrow(adminUpdateUserRoleSchema, req.body);
    const user = await AdminService.updateUserRole(id, req.user.id, role);
    return res.status(200).json({ user });
  }

  static async updateUserStatus(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const id = parseOrThrow(cuidSchema, req.params.id);
    const { isActive } = parseOrThrow(adminUpdateUserStatusSchema, req.body);
    const user = await AdminService.updateUserStatus(id, req.user.id, isActive);
    return res.status(200).json({ user });
  }

  static async listAuditLogs(req: Request, res: Response) {
    const query = parseOrThrow(auditLogQuerySchema, req.query);
    const result = await AdminService.listAuditLogs(query);
    return res.status(200).json(result);
  }

  static async listJurisdictionRules(_req: Request, res: Response) {
    const rules = await AdminService.listJurisdictionRules();
    return res.status(200).json({ rules });
  }

  static async createJurisdictionRule(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const data = parseOrThrow(jurisdictionRuleSchema, req.body);
    const rule = await AdminService.createJurisdictionRule(req.user.id, data);
    return res.status(201).json({ rule });
  }

  static async updateJurisdictionRule(req: Request, res: Response) {
    if (!req.user) throw new AppError(401, "Unauthorized");
    const id = parseOrThrow(cuidSchema, req.params.id);
    const data = parseOrThrow(updateJurisdictionRuleSchema, req.body);
    const rule = await AdminService.updateJurisdictionRule(
      id,
      req.user.id,
      data,
    );
    return res.status(200).json({ rule });
  }
}
