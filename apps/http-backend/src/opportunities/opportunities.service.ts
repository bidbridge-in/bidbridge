import { prisma, type Prisma, type UserRole } from "@bidbridge/db";
import type {
  CreateOpportunityInput,
  OpportunitySearchQuery,
  UpdateOpportunityInput,
} from "@bidbridge/shared";
import { AppError } from "../utils/AppError.js";
import { recordAuditLog } from "../utils/audit.js";
import { scoreStartupOpportunityMatch } from "../utils/matching.js";

export class OpportunitiesService {
  private static async verifyTenderDocOwnership(
    tenderDocId: string,
    departmentId: string,
  ) {
    const doc = await prisma.document.findUnique({
      where: { id: tenderDocId },
      select: { id: true, ownerId: true, docType: true },
    });
    if (!doc) {
      throw new AppError(404, "Tender document not found");
    }
    if (doc.ownerId !== departmentId) {
      throw new AppError(
        403,
        "Forbidden: you do not own this tender document",
      );
    }
    if (doc.docType !== "TENDER_PDF") {
      throw new AppError(400, "Linked document must be of type TENDER_PDF");
    }
  }

  private static async assertOwnedOpportunity(
    opportunityId: string,
    departmentId: string,
  ) {
    const opportunity = await prisma.opportunity.findUnique({
      where: { id: opportunityId },
    });
    if (!opportunity) {
      throw new AppError(404, "Opportunity not found");
    }
    if (opportunity.departmentId !== departmentId) {
      throw new AppError(403, "Forbidden: you do not own this opportunity");
    }
    return opportunity;
  }

  static async create(departmentId: string, input: CreateOpportunityInput) {
    if (input.tenderDocId) {
      await this.verifyTenderDocOwnership(input.tenderDocId, departmentId);
    }

    const opportunity = await prisma.opportunity.create({
      data: {
        departmentId,
        title: input.title,
        referenceNumber: input.referenceNumber ?? null,
        sector: input.sector,
        scope: input.scope,
        eligibilityText: input.eligibilityText,
        jurisdictionType: input.jurisdictionType,
        state: input.isPanIndia ? null : (input.state ?? null),
        isPanIndia: input.isPanIndia,
        requiredDocTypes: input.requiredDocTypes,
        deadline: input.deadline,
        tenderDocId: input.tenderDocId ?? null,
        status: "DRAFT",
        ...(input.criteria && input.criteria.length > 0
          ? {
              criteria: {
                create: input.criteria.map((c, idx) => ({
                  name: c.name,
                  description: c.description ?? null,
                  maxScore: c.maxScore,
                  weight: c.weight ?? null,
                  sortOrder: c.sortOrder ?? idx,
                })),
              },
            }
          : {}),
      },
      include: {
        criteria: { orderBy: { sortOrder: "asc" } },
      },
    });

    await recordAuditLog({
      actorId: departmentId,
      action: "OPPORTUNITY_CREATED",
      entity: "Opportunity",
      entityId: opportunity.id,
      metadata: { status: opportunity.status, sector: opportunity.sector },
    });

    return opportunity;
  }

  static async list(
    userId: string,
    role: UserRole,
    query: OpportunitySearchQuery & { mine?: boolean },
  ) {
    const where: Prisma.OpportunityWhereInput = {};

    if (role === "DEPARTMENT" && query.mine) {
      where.departmentId = userId;
      if (query.status) where.status = query.status;
    } else if (role === "ADMIN" && query.status) {
      where.status = query.status;
    } else {
      where.status = "PUBLISHED";
    }

    if (query.sector) {
      where.sector = { contains: query.sector, mode: "insensitive" };
    }
    if (query.jurisdictionType) {
      where.jurisdictionType = query.jurisdictionType;
    }
    if (query.state) {
      where.OR = [
        { isPanIndia: true },
        { state: { equals: query.state, mode: "insensitive" } },
      ];
    }
    if (query.deadlineBefore || query.deadlineAfter) {
      where.deadline = {
        ...(query.deadlineBefore ? { lte: query.deadlineBefore } : {}),
        ...(query.deadlineAfter ? { gte: query.deadlineAfter } : {}),
      };
    }
    if (query.q) {
      const searchConditions: Prisma.OpportunityWhereInput[] = [
        { title: { contains: query.q, mode: "insensitive" } },
        { sector: { contains: query.q, mode: "insensitive" } },
        { scope: { contains: query.q, mode: "insensitive" } },
        { referenceNumber: { contains: query.q, mode: "insensitive" } },
      ];
      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchConditions }];
        delete where.OR;
      } else {
        where.OR = searchConditions;
      }
    }

    const skip = (query.page - 1) * query.limit;
    const include = {
      department: {
        select: {
          id: true,
          name: true,
          departmentProfile: {
            select: { departmentName: true, jurisdictionType: true, state: true },
          },
        },
      },
      tenderDoc: {
        select: { id: true, fileName: true, uploadedAt: true },
      },
      _count: { select: { proposals: true } },
    };

    const startupProfile =
      role === "STARTUP" && query.ranked
        ? await prisma.startupProfile.findUnique({ where: { userId } })
        : null;

    if (startupProfile) {
      const allOpportunities = await prisma.opportunity.findMany({
        where,
        include,
      });
      const corpus = allOpportunities.map(
        (o) => `${o.title} ${o.sector} ${o.scope} ${o.eligibilityText}`,
      );
      const ranked = allOpportunities
        .map((opp) => ({
          ...opp,
          match: scoreStartupOpportunityMatch(startupProfile, opp, corpus),
        }))
        .sort((a, b) => b.match.score - a.match.score);

      return {
        items: ranked.slice(skip, skip + query.limit),
        pagination: {
          page: query.page,
          limit: query.limit,
          total: ranked.length,
          totalPages: Math.ceil(ranked.length / query.limit),
        },
      };
    }

    const [items, total] = await prisma.$transaction([
      prisma.opportunity.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
        include,
      }),
      prisma.opportunity.count({ where }),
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

  static async getById(opportunityId: string, userId: string, role: UserRole) {
    const opportunity = await prisma.opportunity.findUnique({
      where: { id: opportunityId },
      include: {
        department: {
          select: {
            id: true,
            name: true,
            departmentProfile: true,
          },
        },
        tenderDoc: {
          select: {
            id: true,
            fileName: true,
            fileSizeBytes: true,
            contentHash: true,
            uploadedAt: true,
          },
        },
        criteria: { orderBy: { sortOrder: "asc" } },
        tenderSummaries: {
          where: { isActive: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    if (!opportunity) {
      throw new AppError(404, "Opportunity not found");
    }

    if (
      opportunity.status === "DRAFT" &&
      role !== "ADMIN" &&
      opportunity.departmentId !== userId
    ) {
      throw new AppError(403, "Forbidden: draft opportunity is not published");
    }

    return opportunity;
  }

  static async update(
    opportunityId: string,
    departmentId: string,
    input: UpdateOpportunityInput,
  ) {
    const existing = await this.assertOwnedOpportunity(
      opportunityId,
      departmentId,
    );

    if (existing.status === "CLOSED") {
      throw new AppError(409, "Closed opportunities cannot be modified");
    }

    const tenderDocChanged =
      input.tenderDocId !== undefined &&
      input.tenderDocId !== existing.tenderDocId;

    if (input.tenderDocId) {
      await this.verifyTenderDocOwnership(input.tenderDocId, departmentId);
    }

    const nextIsPanIndia = input.isPanIndia ?? existing.isPanIndia;
    const nextState = nextIsPanIndia
      ? null
      : (input.state !== undefined ? input.state : existing.state);

    if (!nextIsPanIndia && !nextState) {
      throw new AppError(
        400,
        "State is required when opportunity is not Pan-India",
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (tenderDocChanged) {
        await tx.tenderSummary.updateMany({
          where: { opportunityId, isActive: true },
          data: { isActive: false },
        });
      }

      if (input.criteria) {
        await tx.opportunityCriterion.deleteMany({ where: { opportunityId } });
      }

      return tx.opportunity.update({
        where: { id: opportunityId },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.referenceNumber !== undefined
            ? { referenceNumber: input.referenceNumber }
            : {}),
          ...(input.sector !== undefined ? { sector: input.sector } : {}),
          ...(input.scope !== undefined ? { scope: input.scope } : {}),
          ...(input.eligibilityText !== undefined
            ? { eligibilityText: input.eligibilityText }
            : {}),
          ...(input.jurisdictionType !== undefined
            ? { jurisdictionType: input.jurisdictionType }
            : {}),
          isPanIndia: nextIsPanIndia,
          state: nextState,
          ...(input.requiredDocTypes !== undefined
            ? { requiredDocTypes: input.requiredDocTypes }
            : {}),
          ...(input.deadline !== undefined ? { deadline: input.deadline } : {}),
          ...(input.tenderDocId !== undefined
            ? { tenderDocId: input.tenderDocId }
            : {}),
          ...(input.criteria
            ? {
                criteria: {
                  create: input.criteria.map((c, idx) => ({
                    name: c.name,
                    description: c.description ?? null,
                    maxScore: c.maxScore,
                    weight: c.weight ?? null,
                    sortOrder: c.sortOrder ?? idx,
                  })),
                },
              }
            : {}),
        },
        include: { criteria: { orderBy: { sortOrder: "asc" } } },
      });
    });

    await recordAuditLog({
      actorId: departmentId,
      action: tenderDocChanged
        ? "OPPORTUNITY_TENDER_REPLACED"
        : "OPPORTUNITY_UPDATED",
      entity: "Opportunity",
      entityId: opportunityId,
      metadata: { tenderDocChanged },
    });

    return updated;
  }

  static async publish(opportunityId: string, departmentId: string) {
    const existing = await this.assertOwnedOpportunity(
      opportunityId,
      departmentId,
    );

    if (existing.status !== "DRAFT") {
      throw new AppError(409, "Only DRAFT opportunities can be published");
    }

    if (existing.deadline <= new Date()) {
      throw new AppError(
        400,
        "Submission deadline must be in the future before publishing",
      );
    }

    const updated = await prisma.opportunity.update({
      where: { id: opportunityId },
      data: {
        status: "PUBLISHED",
        publishedAt: new Date(),
      },
    });

    await recordAuditLog({
      actorId: departmentId,
      action: "OPPORTUNITY_PUBLISHED",
      entity: "Opportunity",
      entityId: opportunityId,
      metadata: { deadline: updated.deadline.toISOString() },
    });

    return updated;
  }

  static async close(opportunityId: string, departmentId: string) {
    const existing = await this.assertOwnedOpportunity(
      opportunityId,
      departmentId,
    );

    if (existing.status === "CLOSED") {
      throw new AppError(409, "Opportunity is already closed");
    }

    const updated = await prisma.opportunity.update({
      where: { id: opportunityId },
      data: {
        status: "CLOSED",
        closedAt: new Date(),
      },
    });

    await recordAuditLog({
      actorId: departmentId,
      action: "OPPORTUNITY_CLOSED",
      entity: "Opportunity",
      entityId: opportunityId,
      metadata: { previousStatus: existing.status },
    });

    return updated;
  }
}
