import { prisma, type Prisma, type UserRole } from "@bidbridge/db";
import type {
  AuditLogQuery,
  JurisdictionRuleInput,
  PaginationQuery,
  UpdateJurisdictionRuleInput,
} from "@bidbridge/shared";
import { AppError } from "../utils/AppError.js";
import { recordAuditLog } from "../utils/audit.js";

export class AdminService {
  static async listUsers(query: PaginationQuery) {
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await prisma.$transaction([
      prisma.user.findMany({
        skip,
        take: query.limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
      }),
      prisma.user.count(),
    ]);

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  static async updateUserRole(
    targetUserId: string,
    adminId: string,
    role: UserRole,
  ) {
    const existing = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, role: true },
    });
    if (!existing) {
      throw new AppError(404, "User not found");
    }

    const updated = await prisma.user.update({
      where: { id: targetUserId },
      data: { role },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    await recordAuditLog({
      actorId: adminId,
      action: "USER_ROLE_UPDATED",
      entity: "User",
      entityId: targetUserId,
      metadata: { fromRole: existing.role, toRole: role },
    });

    return updated;
  }

  static async updateUserStatus(
    targetUserId: string,
    adminId: string,
    isActive: boolean,
  ) {
    if (targetUserId === adminId && !isActive) {
      throw new AppError(400, "Admin cannot deactivate their own account");
    }

    const existing = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, isActive: true },
    });
    if (!existing) {
      throw new AppError(404, "User not found");
    }

    const updated = await prisma.user.update({
      where: { id: targetUserId },
      data: { isActive },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    await recordAuditLog({
      actorId: adminId,
      action: isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
      entity: "User",
      entityId: targetUserId,
      metadata: { fromActive: existing.isActive, toActive: isActive },
    });

    return updated;
  }

  static async listAuditLogs(query: AuditLogQuery) {
    const where: Prisma.AuditLogWhereInput = {};
    if (query.actorId) where.actorId = query.actorId;
    if (query.entity) where.entity = query.entity;
    if (query.entityId) where.entityId = query.entityId;
    if (query.action) where.action = query.action;
    if (query.from || query.to) {
      where.timestamp = {
        ...(query.from ? { gte: query.from } : {}),
        ...(query.to ? { lte: query.to } : {}),
      };
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await prisma.$transaction([
      prisma.auditLog.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { timestamp: "desc" },
        include: {
          actor: { select: { id: true, name: true, email: true, role: true } },
        },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  static async listJurisdictionRules() {
    return prisma.jurisdictionRule.findMany({
      orderBy: [{ jurisdictionType: "asc" }, { ruleCode: "asc" }],
    });
  }

  static async createJurisdictionRule(
    adminId: string,
    input: JurisdictionRuleInput,
  ) {
    const rule = await prisma.jurisdictionRule.create({
      data: {
        jurisdictionType: input.jurisdictionType,
        state: input.jurisdictionType === "CENTRAL" ? null : (input.state ?? null),
        ruleCode: input.ruleCode,
        title: input.title,
        description: input.description,
        appliesToDpiit: input.appliesToDpiit,
        emdExempt: input.emdExempt,
        turnoverExempt: input.turnoverExempt,
        experienceExempt: input.experienceExempt,
        exemptedDocTypes: input.exemptedDocTypes,
        isActive: input.isActive,
      },
    });

    await recordAuditLog({
      actorId: adminId,
      action: "JURISDICTION_RULE_CREATED",
      entity: "JurisdictionRule",
      entityId: rule.id,
      metadata: { ruleCode: rule.ruleCode },
    });

    return rule;
  }

  static async updateJurisdictionRule(
    ruleId: string,
    adminId: string,
    input: UpdateJurisdictionRuleInput,
  ) {
    const rule = await prisma.jurisdictionRule.update({
      where: { id: ruleId },
      data: {
        ...(input.jurisdictionType !== undefined
          ? { jurisdictionType: input.jurisdictionType }
          : {}),
        ...(input.state !== undefined ? { state: input.state } : {}),
        ...(input.ruleCode !== undefined ? { ruleCode: input.ruleCode } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.appliesToDpiit !== undefined
          ? { appliesToDpiit: input.appliesToDpiit }
          : {}),
        ...(input.emdExempt !== undefined ? { emdExempt: input.emdExempt } : {}),
        ...(input.turnoverExempt !== undefined
          ? { turnoverExempt: input.turnoverExempt }
          : {}),
        ...(input.experienceExempt !== undefined
          ? { experienceExempt: input.experienceExempt }
          : {}),
        ...(input.exemptedDocTypes !== undefined
          ? { exemptedDocTypes: input.exemptedDocTypes }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    await recordAuditLog({
      actorId: adminId,
      action: "JURISDICTION_RULE_UPDATED",
      entity: "JurisdictionRule",
      entityId: rule.id,
      metadata: { ruleCode: rule.ruleCode, isActive: rule.isActive },
    });

    return rule;
  }
}
