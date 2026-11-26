import * as z from "zod";
import { documentTypeSchema } from "./enums.js";

export const MAX_DOCUMENT_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
export const ALLOWED_DOCUMENT_MIME_TYPES = ["application/pdf"] as const;

export const documentUploadRequestSchema = z.object({
  docType: documentTypeSchema,
  fileName: z
    .string()
    .trim()
    .min(1, "File name is required")
    .max(255, "File name cannot exceed 255 characters"),
  mimeType: z.enum(ALLOWED_DOCUMENT_MIME_TYPES, {
    error: "Only PDF documents (application/pdf) are allowed",
  }),
  fileSizeBytes: z
    .number()
    .int()
    .positive("File size must be positive")
    .max(MAX_DOCUMENT_SIZE_BYTES, "File size cannot exceed 15 MB"),
  contentHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/i, "Content hash must be a valid SHA-256 hex digest")
    .optional(),
});

export const attachOpportunityTenderDocSchema = z.object({
  documentId: z.cuid("Invalid document ID"),
});

export type DocumentUploadRequestInput = z.infer<
  typeof documentUploadRequestSchema
>;
export type AttachOpportunityTenderDocInput = z.infer<
  typeof attachOpportunityTenderDocSchema
>;
