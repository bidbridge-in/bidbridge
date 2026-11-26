import * as z from "zod";
import { cuidSchema, departmentProposalStatusSchema } from "./enums.js";

export const createProposalSchema = z.object({
  opportunityId: cuidSchema,
  coverNote: z
    .string()
    .trim()
    .max(10000, "Cover note cannot exceed 10000 characters")
    .optional()
    .nullable(),
  attachmentIds: z
    .array(cuidSchema)
    .max(20, "Maximum 20 attachments allowed")
    .default([]),
});

export const updateProposalSchema = z.object({
  coverNote: z
    .string()
    .trim()
    .max(10000, "Cover note cannot exceed 10000 characters")
    .optional()
    .nullable(),
  attachmentIds: z
    .array(cuidSchema)
    .max(20, "Maximum 20 attachments allowed")
    .optional(),
});

export const updateProposalStatusSchema = z.object({
  status: departmentProposalStatusSchema,
  note: z
    .string()
    .trim()
    .max(1000, "Review note cannot exceed 1000 characters")
    .optional(),
});

export const evaluationItemSchema = z
  .object({
    criterionId: cuidSchema.optional().nullable(),
    criterion: z
      .string()
      .trim()
      .min(2, "Criterion name is required")
      .max(120, "Criterion name cannot exceed 120 characters"),
    score: z.number().min(0, "Score cannot be negative"),
    maxScore: z.number().positive("Max score must be positive").max(1000),
    note: z
      .string()
      .trim()
      .max(2000, "Evaluation note cannot exceed 2000 characters")
      .optional()
      .nullable(),
  })
  .refine((data) => data.score <= data.maxScore, {
    message: "Score cannot exceed maxScore",
    path: ["score"],
  });

export const submitProposalEvaluationsSchema = z.object({
  evaluations: z
    .array(evaluationItemSchema)
    .min(1, "At least one criterion evaluation is required")
    .max(20),
});

export type CreateProposalInput = z.infer<typeof createProposalSchema>;
export type UpdateProposalInput = z.infer<typeof updateProposalSchema>;
export type UpdateProposalStatusInput = z.infer<
  typeof updateProposalStatusSchema
>;
export type EvaluationItemInput = z.infer<typeof evaluationItemSchema>;
export type SubmitProposalEvaluationsInput = z.infer<
  typeof submitProposalEvaluationsSchema
>;
