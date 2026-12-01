import { prisma } from "@bidbridge/db";
import type {
  CreateProposalInput,
  SubmitProposalEvaluationsInput,
  UpdateProposalInput,
  UpdateProposalStatusInput,
} from "@bidbridge/shared";
import { AppError } from "../utils/AppError.js";
import { recordAuditLog } from "../utils/audit.js";

export class ProposalsService {
  private static async getStartupProfileOrThrow(userId: string) {
    const startup = await prisma.startupProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!startup) {
      throw new AppError(
        400,
        "Complete your startup profile before creating a proposal",
      );
    }
    return startup;
  }

  private static async verifyOwnedDocuments(
    attachmentIds: string[],
    ownerId: string,
  ) {
    if (attachmentIds.length === 0) return;
    const uniqueIds = Array.from(new Set(attachmentIds));
    const ownedDocs = await prisma.document.findMany({
      where: {
        id: { in: uniqueIds },
        ownerId,
      },
      select: { id: true },
    });
    if (ownedDocs.length !== uniqueIds.length) {
      throw new AppError(
        403,
        "One or more attachment documents are invalid or not owned by you",
      );
    }
  }

  private static assertOpenForSubmission(opportunity: {
    status: string;
    deadline: Date;
  }) {
    if (opportunity.status !== "PUBLISHED") {
      throw new AppError(
        409,
        "Proposals can only be created or submitted for PUBLISHED opportunities",
      );
    }
    if (new Date() > opportunity.deadline) {
      throw new AppError(
        409,
        "Submission deadline has passed for this opportunity",
      );
    }
  }

  static async createDraft(userId: string, input: CreateProposalInput) {
    const startup = await this.getStartupProfileOrThrow(userId);
    const opportunity = await prisma.opportunity.findUnique({
      where: { id: input.opportunityId },
      select: { id: true, status: true, deadline: true },
    });
    if (!opportunity) {
      throw new AppError(404, "Opportunity not found");
    }

    this.assertOpenForSubmission(opportunity);
    await this.verifyOwnedDocuments(input.attachmentIds, userId);

    const uniqueAttachments = Array.from(new Set(input.attachmentIds));

    const proposal = await prisma.proposal.create({
      data: {
        startupId: startup.id,
        opportunityId: opportunity.id,
        coverNote: input.coverNote ?? null,
        status: "DRAFT",
        attachments: {
          create: uniqueAttachments.map((documentId) => ({ documentId })),
        },
      },
      include: {
        attachments: { include: { document: true } },
      },
    });

    await recordAuditLog({
      actorId: userId,
      action: "PROPOSAL_DRAFT_CREATED",
      entity: "Proposal",
      entityId: proposal.id,
      metadata: { opportunityId: opportunity.id },
    });

    return proposal;
  }

  static async updateDraft(
    proposalId: string,
    userId: string,
    input: UpdateProposalInput,
  ) {
    const startup = await this.getStartupProfileOrThrow(userId);
    const proposal = await prisma.proposal.findUnique({
      where: { id: proposalId },
      include: { opportunity: { select: { status: true, deadline: true } } },
    });

    if (!proposal) {
      throw new AppError(404, "Proposal not found");
    }
    if (proposal.startupId !== startup.id) {
      throw new AppError(403, "Forbidden: you do not own this proposal");
    }
    if (proposal.status !== "DRAFT") {
      throw new AppError(409, "Submitted proposals cannot be edited");
    }

    this.assertOpenForSubmission(proposal.opportunity);

    if (input.attachmentIds) {
      await this.verifyOwnedDocuments(input.attachmentIds, userId);
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (input.attachmentIds) {
        await tx.proposalDocument.deleteMany({ where: { proposalId } });
      }

      return tx.proposal.update({
        where: { id: proposalId },
        data: {
          ...(input.coverNote !== undefined
            ? { coverNote: input.coverNote }
            : {}),
          ...(input.attachmentIds
            ? {
                attachments: {
                  create: Array.from(new Set(input.attachmentIds)).map(
                    (documentId) => ({ documentId }),
                  ),
                },
              }
            : {}),
        },
        include: {
          attachments: { include: { document: true } },
        },
      });
    });

    return updated;
  }

  static async submit(proposalId: string, userId: string) {
    const startup = await this.getStartupProfileOrThrow(userId);
    const proposal = await prisma.proposal.findUnique({
      where: { id: proposalId },
      include: { opportunity: { select: { status: true, deadline: true } } },
    });

    if (!proposal) {
      throw new AppError(404, "Proposal not found");
    }
    if (proposal.startupId !== startup.id) {
      throw new AppError(403, "Forbidden: you do not own this proposal");
    }
    if (proposal.status !== "DRAFT") {
      throw new AppError(409, "Proposal has already been submitted");
    }

    this.assertOpenForSubmission(proposal.opportunity);

    const submitted = await prisma.proposal.update({
      where: { id: proposalId },
      data: {
        status: "SUBMITTED",
        submittedAt: new Date(),
      },
      include: {
        attachments: { include: { document: true } },
      },
    });

    await recordAuditLog({
      actorId: userId,
      action: "PROPOSAL_SUBMITTED",
      entity: "Proposal",
      entityId: submitted.id,
      metadata: { opportunityId: submitted.opportunityId },
    });

    return submitted;
  }

  static async listMine(userId: string) {
    const startup = await prisma.startupProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!startup) return [];

    return prisma.proposal.findMany({
      where: { startupId: startup.id },
      orderBy: { updatedAt: "desc" },
      include: {
        opportunity: {
          select: {
            id: true,
            title: true,
            sector: true,
            status: true,
            deadline: true,
          },
        },
        attachments: {
          include: {
            document: {
              select: { id: true, docType: true, fileName: true, uploadedAt: true },
            },
          },
        },
        evaluations: {
          select: {
            id: true,
            criterion: true,
            score: true,
            maxScore: true,
            note: true,
            createdAt: true,
          },
        },
      },
    });
  }

  static async listForOpportunity(opportunityId: string, departmentId: string) {
    const opportunity = await prisma.opportunity.findUnique({
      where: { id: opportunityId },
      select: { id: true, departmentId: true },
    });
    if (!opportunity) {
      throw new AppError(404, "Opportunity not found");
    }
    if (opportunity.departmentId !== departmentId) {
      throw new AppError(403, "Forbidden: you do not own this opportunity");
    }

    return prisma.proposal.findMany({
      where: {
        opportunityId,
        status: { not: "DRAFT" },
      },
      orderBy: { submittedAt: "asc" },
      include: {
        startup: {
          select: {
            id: true,
            companyName: true,
            domain: true,
            state: true,
            dpiitStatus: true,
          },
        },
        attachments: {
          include: {
            document: {
              select: { id: true, docType: true, fileName: true, uploadedAt: true },
            },
          },
        },
        evaluations: {
          orderBy: { createdAt: "asc" },
        },
      },
    });
  }

  static async submitEvaluations(
    proposalId: string,
    reviewerId: string,
    input: SubmitProposalEvaluationsInput,
  ) {
    const proposal = await prisma.proposal.findUnique({
      where: { id: proposalId },
      include: {
        opportunity: {
          select: {
            id: true,
            departmentId: true,
            criteria: { select: { id: true, name: true, maxScore: true } },
          },
        },
      },
    });

    if (!proposal) {
      throw new AppError(404, "Proposal not found");
    }
    if (proposal.opportunity.departmentId !== reviewerId) {
      throw new AppError(
        403,
        "Forbidden: only the owning department can score this proposal",
      );
    }
    if (proposal.status === "DRAFT") {
      throw new AppError(409, "Cannot evaluate an unsubmitted draft proposal");
    }

    const criteriaById = new Map(
      proposal.opportunity.criteria.map((c) => [c.id, c]),
    );
    for (const item of input.evaluations) {
      if (item.criterionId) {
        const rubricItem = criteriaById.get(item.criterionId);
        if (!rubricItem) {
          throw new AppError(
            400,
            "criterionId does not belong to this opportunity rubric",
          );
        }
        if (item.score > rubricItem.maxScore) {
          throw new AppError(
            400,
            `Score for ${rubricItem.name} cannot exceed rubric maxScore (${rubricItem.maxScore})`,
          );
        }
      }
    }

    const saved = await prisma.$transaction(async (tx) => {
      const results = [];
      for (const item of input.evaluations) {
        const row = await tx.evaluation.upsert({
          where: {
            proposalId_reviewerId_criterion: {
              proposalId,
              reviewerId,
              criterion: item.criterion,
            },
          },
          update: {
            criterionId: item.criterionId ?? null,
            score: item.score,
            maxScore: item.maxScore,
            note: item.note ?? null,
          },
          create: {
            proposalId,
            reviewerId,
            criterionId: item.criterionId ?? null,
            criterion: item.criterion,
            score: item.score,
            maxScore: item.maxScore,
            note: item.note ?? null,
          },
        });
        results.push(row);
      }

      if (proposal.status === "SUBMITTED") {
        await tx.proposal.update({
          where: { id: proposalId },
          data: { status: "UNDER_REVIEW" },
        });
      }

      return results;
    });

    await recordAuditLog({
      actorId: reviewerId,
      action: "PROPOSAL_EVALUATED",
      entity: "Proposal",
      entityId: proposalId,
      metadata: { criteriaCount: saved.length },
    });

    return saved;
  }

  static async updateStatus(
    proposalId: string,
    departmentId: string,
    input: UpdateProposalStatusInput,
  ) {
    const proposal = await prisma.proposal.findUnique({
      where: { id: proposalId },
      include: { opportunity: { select: { departmentId: true } } },
    });

    if (!proposal) {
      throw new AppError(404, "Proposal not found");
    }
    if (proposal.opportunity.departmentId !== departmentId) {
      throw new AppError(
        403,
        "Forbidden: only the owning department can update proposal status",
      );
    }
    if (proposal.status === "DRAFT") {
      throw new AppError(409, "Cannot review an unsubmitted draft proposal");
    }

    const updated = await prisma.proposal.update({
      where: { id: proposalId },
      data: { status: input.status },
    });

    await recordAuditLog({
      actorId: departmentId,
      action: "PROPOSAL_STATUS_UPDATED",
      entity: "Proposal",
      entityId: proposalId,
      metadata: {
        fromStatus: proposal.status,
        toStatus: input.status,
        ...(input.note ? { note: input.note } : {}),
      },
    });

    return updated;
  }
}
