import * as z from "zod";
import { cuidSchema, paginationQuerySchema, userRoleSchema } from "./enums.js";

export const adminUpdateUserRoleSchema = z.object({
  role: userRoleSchema,
});

export const adminUpdateUserStatusSchema = z.object({
  isActive: z.boolean(),
});

export const auditLogQuerySchema = paginationQuerySchema.extend({
  actorId: cuidSchema.optional(),
  entity: z.string().trim().max(80).optional(),
  entityId: z.string().trim().max(80).optional(),
  action: z.string().trim().max(80).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export type AdminUpdateUserRoleInput = z.infer<
  typeof adminUpdateUserRoleSchema
>;
export type AdminUpdateUserStatusInput = z.infer<
  typeof adminUpdateUserStatusSchema
>;
export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
