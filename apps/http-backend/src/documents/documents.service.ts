import crypto from "node:crypto";
import { prisma, type UserRole } from "@bidbridge/db";
import type { DocumentUploadRequestInput } from "@bidbridge/shared";
import { AppError } from "../utils/AppError.js";
import { recordAuditLog } from "../utils/audit.js";
import { env } from "../utils/env.js";
import { R2Storage } from "../utils/r2.js";

function sanitizeFileName(fileName: string): string {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
}

export class DocumentsService {
  static async createUploadUrl(
    userId: string,
    role: UserRole,
    input: DocumentUploadRequestInput,
  ) {
    if (input.docType === "TENDER_PDF" && role === "STARTUP") {
      throw new AppError(403, "Startups cannot upload official tender PDFs");
    }

    if (
      input.docType !== "TENDER_PDF" &&
      input.docType !== "OTHER_SUPPORTING" &&
      role === "DEPARTMENT"
    ) {
      throw new AppError(
        403,
        "Departments may only upload TENDER_PDF or OTHER_SUPPORTING documents",
      );
    }

    const isPublic = input.docType === "TENDER_PDF";
    const prefix = isPublic ? "tenders" : `startups/${userId}`;
    const safeName = sanitizeFileName(input.fileName);
    const storageKey = `${prefix}/${crypto.randomUUID()}-${safeName}`;

    const uploadUrl = R2Storage.createUploadUrl(storageKey);

    const document = await prisma.document.create({
      data: {
        ownerId: userId,
        docType: input.docType,
        fileName: input.fileName,
        mimeType: input.mimeType,
        fileSizeBytes: input.fileSizeBytes,
        storageKey,
        contentHash: input.contentHash ?? null,
        isPublic,
      },
    });

    await recordAuditLog({
      actorId: userId,
      action: "DOCUMENT_UPLOAD_URL_ISSUED",
      entity: "Document",
      entityId: document.id,
      metadata: {
        docType: document.docType,
        isPublic: document.isPublic,
        fileSizeBytes: document.fileSizeBytes,
      },
    });

    return {
      document,
      uploadUrl,
      expiresInSeconds: env.R2_SIGNED_URL_TTL_SECONDS,
    };
  }

  static async listMine(userId: string) {
    return prisma.document.findMany({
      where: { ownerId: userId },
      orderBy: { uploadedAt: "desc" },
    });
  }

  static async getDownloadUrl(
    documentId: string,
    requesterId: string,
    requesterRole: UserRole,
  ) {
    const document = await prisma.document.findUnique({
      where: { id: documentId },
    });

    if (!document) {
      throw new AppError(404, "Document not found");
    }

    let allowed = document.isPublic || document.ownerId === requesterId;

    if (!allowed && requesterRole === "DEPARTMENT") {
      const sharedProposalDoc = await prisma.proposalDocument.findFirst({
        where: {
          documentId: document.id,
          proposal: {
            status: { not: "DRAFT" },
            opportunity: { departmentId: requesterId },
          },
        },
        select: { id: true },
      });
      allowed = !!sharedProposalDoc;
    }

    if (!allowed) {
      throw new AppError(403, "Forbidden: you do not have access to this file");
    }

    const downloadUrl = R2Storage.createDownloadUrl(
      document.storageKey,
      document.fileName,
    );

    return {
      documentId: document.id,
      fileName: document.fileName,
      downloadUrl,
      expiresInSeconds: env.R2_SIGNED_URL_TTL_SECONDS,
    };
  }

  static async deleteDocument(documentId: string, requesterId: string) {
    const document = await prisma.document.findUnique({
      where: { id: documentId },
      include: {
        opportunities: { select: { id: true } },
        proposalAttachments: {
          select: {
            proposal: { select: { status: true } },
          },
        },
      },
    });

    if (!document) {
      throw new AppError(404, "Document not found");
    }

    if (document.ownerId !== requesterId) {
      throw new AppError(403, "Forbidden: only the owner can delete this file");
    }

    if (document.opportunities.length > 0) {
      throw new AppError(
        409,
        "Cannot delete a tender document currently linked to an opportunity",
      );
    }

    const usedInSubmittedProposal = document.proposalAttachments.some(
      (item) => item.proposal.status !== "DRAFT",
    );
    if (usedInSubmittedProposal) {
      throw new AppError(
        409,
        "Cannot delete a document attached to a submitted proposal",
      );
    }

    await prisma.document.delete({ where: { id: document.id } });
    await R2Storage.deleteObject(document.storageKey);

    await recordAuditLog({
      actorId: requesterId,
      action: "DOCUMENT_DELETED",
      entity: "Document",
      entityId: document.id,
      metadata: { docType: document.docType },
    });
  }
}
