import * as z from "zod";
import {
  cuidSchema,
  documentTypeSchema,
  jurisdictionTypeSchema,
  opportunityStatusSchema,
  paginationQuerySchema,
} from "./enums.js";

export const opportunityCriterionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Criterion name must be at least 2 characters")
    .max(120, "Criterion name cannot exceed 120 characters"),
  description: z.string().trim().max(1000).optional().nullable(),
  maxScore: z.number().positive("Max score must be greater than 0").max(1000),
  weight: z.number().min(0).max(1).optional().nullable(),
  sortOrder: z.number().int().min(0).default(0),
});

export const createOpportunitySchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(5, "Title must be at least 5 characters")
      .max(200, "Title cannot exceed 200 characters"),
    referenceNumber: z.string().trim().max(100).optional().nullable(),
    sector: z
      .string()
      .trim()
      .min(2, "Sector is required")
      .max(100, "Sector cannot exceed 100 characters"),
    scope: z
      .string()
      .trim()
      .min(20, "Scope must be at least 20 characters")
      .max(10000, "Scope cannot exceed 10000 characters"),
    eligibilityText: z
      .string()
      .trim()
      .min(10, "Eligibility text must be at least 10 characters")
      .max(10000, "Eligibility text cannot exceed 10000 characters"),
    jurisdictionType: jurisdictionTypeSchema.default("STATE"),
    state: z.string().trim().max(80).optional().nullable(),
    isPanIndia: z.boolean().default(true),
    requiredDocTypes: z.array(documentTypeSchema).max(20).default([]),
    deadline: z.coerce.date(),
    tenderDocId: cuidSchema.optional().nullable(),
    criteria: z.array(opportunityCriterionSchema).max(20).optional(),
  })
  .refine((data) => data.isPanIndia || (data.state && data.state.length >= 2), {
    message: "State is required when opportunity is not Pan-India",
    path: ["state"],
  });

export const updateOpportunitySchema = z.object({
  title: z.string().trim().min(5).max(200).optional(),
  referenceNumber: z.string().trim().max(100).optional().nullable(),
  sector: z.string().trim().min(2).max(100).optional(),
  scope: z.string().trim().min(20).max(10000).optional(),
  eligibilityText: z.string().trim().min(10).max(10000).optional(),
  jurisdictionType: jurisdictionTypeSchema.optional(),
  state: z.string().trim().max(80).optional().nullable(),
  isPanIndia: z.boolean().optional(),
  requiredDocTypes: z.array(documentTypeSchema).max(20).optional(),
  deadline: z.coerce.date().optional(),
  tenderDocId: cuidSchema.optional().nullable(),
  criteria: z.array(opportunityCriterionSchema).max(20).optional(),
});

export const opportunitySearchQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(150).optional(),
  sector: z.string().trim().max(100).optional(),
  state: z.string().trim().max(80).optional(),
  jurisdictionType: jurisdictionTypeSchema.optional(),
  status: opportunityStatusSchema.optional(),
  deadlineBefore: z.coerce.date().optional(),
  deadlineAfter: z.coerce.date().optional(),
  ranked: z.coerce.boolean().default(true),
});

export const matchingWeightsSchema = z
  .object({
    w1: z.number().min(0).max(1).default(0.35), // Primary sector match
    w2: z.number().min(0).max(1).default(0.3), // Technical capability overlap
    w3: z.number().min(0).max(1).default(0.2), // Geographic / state eligibility
    w4: z.number().min(0).max(1).default(0.15), // TF-IDF keyword similarity
  })
  .refine(
    (w) => Math.abs(w.w1 + w.w2 + w.w3 + w.w4 - 1) < 1e-6,
    "Matching weights w1 + w2 + w3 + w4 must sum to 1",
  );

export const jurisdictionRuleSchema = z.object({
  jurisdictionType: jurisdictionTypeSchema,
  state: z.string().trim().max(80).optional().nullable(),
  ruleCode: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[A-Z0-9_]+$/, "Rule code must be uppercase alphanumeric with _"),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(10).max(3000),
  appliesToDpiit: z.boolean().default(true),
  emdExempt: z.boolean().default(false),
  turnoverExempt: z.boolean().default(false),
  experienceExempt: z.boolean().default(false),
  exemptedDocTypes: z.array(documentTypeSchema).default([]),
  isActive: z.boolean().default(true),
});

export const updateJurisdictionRuleSchema = jurisdictionRuleSchema.partial();

export type OpportunityCriterionInput = z.infer<
  typeof opportunityCriterionSchema
>;
export type CreateOpportunityInput = z.infer<typeof createOpportunitySchema>;
export type UpdateOpportunityInput = z.infer<typeof updateOpportunitySchema>;
export type OpportunitySearchQuery = z.infer<
  typeof opportunitySearchQuerySchema
>;
export type MatchingWeights = z.infer<typeof matchingWeightsSchema>;
export type JurisdictionRuleInput = z.infer<typeof jurisdictionRuleSchema>;
export type UpdateJurisdictionRuleInput = z.infer<
  typeof updateJurisdictionRuleSchema
>;
