import * as z from "zod";
import {
  cuidSchema,
  dpiitStatusSchema,
  jurisdictionTypeSchema,
  paginationQuerySchema,
} from "./enums.js";

export const startupProfileSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(2, "Company name must be at least 2 characters")
    .max(150, "Company name cannot exceed 150 characters"),
  domain: z
    .string()
    .trim()
    .min(2, "Domain must be at least 2 characters")
    .max(100, "Domain cannot exceed 100 characters"),
  capabilities: z
    .array(z.string().trim().min(1).max(80))
    .min(1, "Select at least one capability")
    .max(30, "Maximum 30 capabilities allowed"),
  state: z
    .string()
    .trim()
    .min(2, "State is required")
    .max(80, "State cannot exceed 80 characters"),
  location: z
    .string()
    .trim()
    .min(2, "Location is required")
    .max(150, "Location cannot exceed 150 characters"),
  dpiitStatus: dpiitStatusSchema.default("NOT_REGISTERED"),
  dpiitCertNumber: z
    .string()
    .trim()
    .max(64, "Certificate number cannot exceed 64 characters")
    .optional()
    .nullable(),
  isListed: z.boolean().default(false),
  description: z
    .string()
    .trim()
    .max(2000, "Description cannot exceed 2000 characters")
    .optional()
    .nullable(),
  website: z
    .url("Invalid website URL")
    .max(255)
    .optional()
    .nullable()
    .or(z.literal("")),
});

export const updateStartupProfileSchema = startupProfileSchema.partial();

export const departmentProfileSchema = z
  .object({
    departmentName: z
      .string()
      .trim()
      .min(2, "Department name must be at least 2 characters")
      .max(200, "Department name cannot exceed 200 characters"),
    ministryOrBody: z
      .string()
      .trim()
      .max(200, "Ministry or parent body cannot exceed 200 characters")
      .optional()
      .nullable(),
    jurisdictionType: jurisdictionTypeSchema.default("STATE"),
    state: z
      .string()
      .trim()
      .max(80, "State cannot exceed 80 characters")
      .optional()
      .nullable(),
  })
  .refine(
    (data) =>
      data.jurisdictionType === "CENTRAL" ||
      (typeof data.state === "string" && data.state.length >= 2),
    {
      message: "State is required for STATE or MUNICIPAL departments",
      path: ["state"],
    },
  );

export const updateDepartmentProfileSchema = z.object({
  departmentName: z.string().trim().min(2).max(200).optional(),
  ministryOrBody: z.string().trim().max(200).optional().nullable(),
  jurisdictionType: jurisdictionTypeSchema.optional(),
  state: z.string().trim().max(80).optional().nullable(),
});

export const startupDirectoryQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(120).optional(),
  domain: z.string().trim().max(100).optional(),
  capability: z.string().trim().max(80).optional(),
  state: z.string().trim().max(80).optional(),
  dpiitStatus: dpiitStatusSchema.optional(),
  opportunityId: cuidSchema.optional(),
});

export type StartupProfileInput = z.infer<typeof startupProfileSchema>;
export type UpdateStartupProfileInput = z.infer<
  typeof updateStartupProfileSchema
>;
export type DepartmentProfileInput = z.infer<typeof departmentProfileSchema>;
export type UpdateDepartmentProfileInput = z.infer<
  typeof updateDepartmentProfileSchema
>;
export type StartupDirectoryQuery = z.infer<typeof startupDirectoryQuerySchema>;
