import * as z from "zod";
import { cuidSchema } from "./enums.js";

export const tenderKeyDateSchema = z.object({
  label: z.string().trim().min(1),
  value: z.string().trim().min(1),
});

// Strict structured JSON schema for Gemini advisory tender summarization (Section IV-B).
// Absent fields in the source PDF must be explicitly set to "Not Found".
export const tenderSummaryStructuredSchema = z.object({
  overview: z.string().trim().min(1),
  scopeOfWork: z.string().trim().min(1),
  eligibilityCriteria: z.union([
    z.literal("Not Found"),
    z.array(z.string().trim().min(1)).min(1),
  ]),
  mandatoryDocuments: z.union([
    z.literal("Not Found"),
    z.array(z.string().trim().min(1)).min(1),
  ]),
  submissionProcedure: z.string().trim().min(1),
  keyDates: z.union([
    z.literal("Not Found"),
    z.array(tenderKeyDateSchema).min(1),
  ]),
  evaluationCriteria: z.union([
    z.literal("Not Found"),
    z.array(z.string().trim().min(1)).min(1),
  ]),
  constraintsOrDeliverables: z.union([
    z.literal("Not Found"),
    z.array(z.string().trim().min(1)).min(1),
  ]),
});

export const triggerTenderAnalysisSchema = z.object({
  opportunityId: cuidSchema,
  forceRegenerate: z.boolean().default(false),
});

export type TenderKeyDate = z.infer<typeof tenderKeyDateSchema>;
export type TenderSummaryStructured = z.infer<
  typeof tenderSummaryStructuredSchema
>;
export type TriggerTenderAnalysisInput = z.infer<
  typeof triggerTenderAnalysisSchema
>;
