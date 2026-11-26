import * as z from "zod";

export const userRoleSchema = z.enum(["STARTUP", "DEPARTMENT", "ADMIN"]);
export const publicSignupRoleSchema = z.enum(["STARTUP", "DEPARTMENT"]);

export const dpiitStatusSchema = z.enum([
  "NOT_REGISTERED",
  "PENDING",
  "RECOGNIZED",
]);

export const jurisdictionTypeSchema = z.enum([
  "CENTRAL",
  "STATE",
  "MUNICIPAL",
]);

export const opportunityStatusSchema = z.enum([
  "DRAFT",
  "PUBLISHED",
  "CLOSED",
]);

export const proposalStatusSchema = z.enum([
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "SHORTLISTED",
  "ACCEPTED",
  "REJECTED",
]);

export const departmentProposalStatusSchema = z.enum([
  "UNDER_REVIEW",
  "SHORTLISTED",
  "ACCEPTED",
  "REJECTED",
]);

export const summaryStatusSchema = z.enum([
  "PENDING",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
]);

export const documentTypeSchema = z.enum([
  "TENDER_PDF",
  "DPIIT_CERTIFICATE",
  "PAN_CARD",
  "GST_CERTIFICATE",
  "INCORPORATION_CERTIFICATE",
  "ARCHITECTURE_DOC",
  "PITCH_DECK",
  "SLA_PLAN",
  "SECURITY_NOTE",
  "PRIVACY_NOTE",
  "TEAM_CVS",
  "EXPERIENCE_PROOF",
  "PROPOSAL_PDF",
  "OTHER_SUPPORTING",
]);

export const checklistItemStatusSchema = z.enum([
  "APPEARS_SATISFIED",
  "MISSING",
  "MANUAL_VERIFICATION_REQUIRED",
]);

export const cuidSchema = z.cuid("Invalid identifier");

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type UserRole = z.infer<typeof userRoleSchema>;
export type PublicSignupRole = z.infer<typeof publicSignupRoleSchema>;
export type DpiitStatus = z.infer<typeof dpiitStatusSchema>;
export type JurisdictionType = z.infer<typeof jurisdictionTypeSchema>;
export type OpportunityStatus = z.infer<typeof opportunityStatusSchema>;
export type ProposalStatus = z.infer<typeof proposalStatusSchema>;
export type DepartmentProposalStatus = z.infer<typeof departmentProposalStatusSchema>;
export type SummaryStatus = z.infer<typeof summaryStatusSchema>;
export type DocumentType = z.infer<typeof documentTypeSchema>;
export type ChecklistItemStatus = z.infer<typeof checklistItemStatusSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
