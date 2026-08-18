import "server-only";

import { db } from "@/lib/db";

type WriteAuditLogInput = {
  companyId: string | null;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldValue?: unknown;
  newValue?: unknown;
  ipAddress?: string | null;
};

/**
 * Append-only audit trail. There is deliberately no update/delete API here —
 * audit_logs is immutable to normal application code; only a superuser
 * running SQL directly against the database could alter it.
 */
export async function writeAuditLog(input: WriteAuditLogInput) {
  await db.auditLog.create({
    data: {
      companyId: input.companyId,
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      oldValue: input.oldValue === undefined ? undefined : (input.oldValue as object),
      newValue: input.newValue === undefined ? undefined : (input.newValue as object),
      ipAddress: input.ipAddress ?? null,
    },
  });
}

export async function listAuditLogs(companyId: string, opts: { entityType?: string; entityId?: string; take?: number; skip?: number } = {}) {
  return db.auditLog.findMany({
    where: {
      companyId,
      entityType: opts.entityType,
      entityId: opts.entityId,
    },
    include: { actor: { select: { email: true } } },
    orderBy: { createdAt: "desc" },
    take: opts.take ?? 50,
    skip: opts.skip ?? 0,
  });
}
