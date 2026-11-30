import crypto from "node:crypto";
import { prisma, type UserRole } from "@bidbridge/db";
import { AppError } from "../utils/AppError.js";
import { recordAuditLog } from "../utils/audit.js";
import { env } from "../utils/env.js";
import { extractTextFromPdfBuffer } from "../utils/pdf.js";
import { R2Storage } from "../utils/r2.js";
import { summarizeTenderTextWithGemini } from "./gemini.js";

const ADVISORY_DISCLAIMER =
  "AI-Assisted Advisory: Extracted from the public tender PDF only. Always verify against the official tender document.";

export class AnalysisService {
  static async triggerTenderAnalysis(
    opportunityId: string,
    requesterId: string,
    requesterRole: UserRole,
    forceRegenerate = false,
  ) {
    const opportunity = await prisma.opportunity.findUnique({
      where: { id: opportunityId },
      include: { tenderDoc: true },
    });

    if (!opportunity) {
      throw new AppError(404, "Opportunity not found");
    }

    if (
      opportunity.status === "DRAFT" &&
      requesterRole !== "ADMIN" &&
      opportunity.departmentId !== requesterId
    ) {
      throw new AppError(403, "Forbidden: draft opportunity is not public");
    }

    const doc = opportunity.tenderDoc;
    if (!doc) {
      throw new AppError(
        400,
        "No official tender PDF is attached to this opportunity",
      );
    }

    // Strict boundary: only public tender PDFs may enter the AI pipeline
    if (!doc.isPublic || doc.docType !== "TENDER_PDF") {
      throw new AppError(
        403,
        "AI summarization is restricted strictly to public TENDER_PDF files",
      );
    }

    if (doc.contentHash && !forceRegenerate) {
      const cached = await prisma.tenderSummary.findUnique({
        where: {
          opportunityId_sourceDocId_sourceDocHash: {
            opportunityId,
            sourceDocId: doc.id,
            sourceDocHash: doc.contentHash,
          },
        },
      });
      if (cached && cached.isActive && cached.status === "COMPLETED") {
        return {
          cached: true,
          advisoryDisclaimer: ADVISORY_DISCLAIMER,
          summary: cached,
        };
      }
    }

    // Use existing hash if available, otherwise compute from R2 bytes inside job
    const pendingHash = doc.contentHash ?? `pending-${doc.id}`;

    await prisma.tenderSummary.updateMany({
      where: { opportunityId, isActive: true },
      data: { isActive: false },
    });

    const summary = await prisma.tenderSummary.upsert({
      where: {
        opportunityId_sourceDocId_sourceDocHash: {
          opportunityId,
          sourceDocId: doc.id,
          sourceDocHash: pendingHash,
        },
      },
      update: {
        status: "PENDING",
        errorMessage: null,
        isActive: true,
      },
      create: {
        opportunityId,
        sourceDocId: doc.id,
        sourceDocHash: pendingHash,
        status: "PENDING",
        isActive: true,
      },
    });

    await recordAuditLog({
      actorId: requesterId,
      action: "TENDER_ANALYSIS_QUEUED",
      entity: "TenderSummary",
      entityId: summary.id,
      metadata: { opportunityId, sourceDocId: doc.id },
    });

    // shortcut: in-process background job for prototype responsiveness; move to a persistent worker queue (e.g., BullMQ) if horizontal scaling is added.
    void this.runAnalysisJob(summary.id, opportunityId, doc.id, doc.storageKey);

    return {
      cached: false,
      advisoryDisclaimer: ADVISORY_DISCLAIMER,
      summary,
    };
  }

  private static async runAnalysisJob(
    summaryId: string,
    opportunityId: string,
    sourceDocId: string,
    storageKey: string,
  ) {
    try {
      await prisma.tenderSummary.update({
        where: { id: summaryId },
        data: { status: "PROCESSING" },
      });

      const pdfBuffer = await R2Storage.getObjectBuffer(storageKey);
      const actualHash = crypto
        .createHash("sha256")
        .update(pdfBuffer)
        .digest("hex");

      await prisma.document.update({
        where: { id: sourceDocId },
        data: { contentHash: actualHash },
      });

      // Check if another active completed summary already exists for the verified hash
      const existingCompleted = await prisma.tenderSummary.findUnique({
        where: {
          opportunityId_sourceDocId_sourceDocHash: {
            opportunityId,
            sourceDocId,
            sourceDocHash: actualHash,
          },
        },
      });

      if (
        existingCompleted &&
        existingCompleted.id !== summaryId &&
        existingCompleted.status === "COMPLETED"
      ) {
        await prisma.$transaction([
          prisma.tenderSummary.update({
            where: { id: existingCompleted.id },
            data: { isActive: true },
          }),
          prisma.tenderSummary.delete({ where: { id: summaryId } }),
        ]);
        return;
      }

      const extractedText = extractTextFromPdfBuffer(pdfBuffer);
      const structured = await summarizeTenderTextWithGemini(extractedText);

      await prisma.tenderSummary.update({
        where: { id: summaryId },
        data: {
          sourceDocHash: actualHash,
          status: "COMPLETED",
          structuredJson: structured,
          modelVersion: env.GEMINI_MODEL,
          errorMessage: null,
          generatedAt: new Date(),
          isActive: true,
        },
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Tender PDF analysis failed";
      await prisma.tenderSummary
        .update({
          where: { id: summaryId },
          data: {
            status: "FAILED",
            errorMessage: message,
          },
        })
        .catch(() => undefined);
    }
  }

  static async getTenderAnalysis(
    opportunityId: string,
    requesterId: string,
    requesterRole: UserRole,
  ) {
    const opportunity = await prisma.opportunity.findUnique({
      where: { id: opportunityId },
      select: { id: true, status: true, departmentId: true, tenderDocId: true },
    });

    if (!opportunity) {
      throw new AppError(404, "Opportunity not found");
    }

    if (
      opportunity.status === "DRAFT" &&
      requesterRole !== "ADMIN" &&
      opportunity.departmentId !== requesterId
    ) {
      throw new AppError(403, "Forbidden: draft opportunity is not public");
    }

    const summary = await prisma.tenderSummary.findFirst({
      where: { opportunityId, isActive: true },
      orderBy: { createdAt: "desc" },
    });

    return {
      opportunityId,
      advisoryDisclaimer: ADVISORY_DISCLAIMER,
      summary,
    };
  }
}
