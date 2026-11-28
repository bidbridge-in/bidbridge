import { prisma, type Prisma } from "@bidbridge/db";

interface AuditLogParams {
  actorId?: string | null;
  action: string;
  entity: string;
  entityId: string;
  metadata?: Prisma.InputJsonValue;
}

export async function recordAuditLog({
  actorId,
  action,
  entity,
  entityId,
  metadata,
}: AuditLogParams) {
  await prisma.auditLog.create({
    data: {
      actorId: actorId ?? null,
      action,
      entity,
      entityId,
      ...(metadata !== undefined ? { metadata } : {}),
    },
  });
}
