import "server-only";

import crypto from "crypto";
import { db } from "@/lib/db";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { requirePermission, assertTenantMatch, type AuthContext } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { getStorageProvider } from "@/lib/storage";
import { writeAuditLog } from "./audit.service";
import type { DocumentType } from "@prisma/client";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB
const ALLOWED_MIME_TYPES = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"]);

export async function uploadEmployeeDocument(
  ctx: AuthContext,
  companyId: string,
  employeeId: string,
  input: { type: DocumentType; title: string; file: File },
) {
  requirePermission(ctx, PERMISSIONS.DOCUMENT_WRITE);

  const employee = await db.employee.findUnique({ where: { id: employeeId } });
  if (!employee) throw new NotFoundError("Employee");
  assertTenantMatch(ctx, employee.companyId);

  if (input.file.size === 0) throw new ValidationError("The selected file is empty.");
  if (input.file.size > MAX_FILE_SIZE_BYTES) throw new ValidationError("Files must be 10MB or smaller.");
  if (!ALLOWED_MIME_TYPES.has(input.file.type)) {
    throw new ValidationError("Only PDF, PNG, JPEG, or WEBP files are allowed.");
  }

  const buffer = Buffer.from(await input.file.arrayBuffer());
  const key = `${companyId}/employees/${employeeId}/${crypto.randomUUID()}-${input.file.name}`;

  const storage = getStorageProvider();
  const stored = await storage.put(key, buffer, input.file.type);

  const document = await db.employeeDocument.create({
    data: {
      companyId,
      employeeId,
      type: input.type,
      title: input.title,
      storageKey: stored.key,
      mimeType: stored.mimeType,
      sizeBytes: stored.size,
      uploadedById: ctx.userId,
    },
  });

  await writeAuditLog({ companyId, actorId: ctx.userId, action: "document.uploaded", entityType: "EmployeeDocument", entityId: document.id, newValue: { title: input.title, type: input.type } });

  return document;
}

export async function getDocumentDownloadUrl(ctx: AuthContext, companyId: string, documentId: string) {
  requirePermission(ctx, PERMISSIONS.DOCUMENT_READ);

  const document = await db.employeeDocument.findUnique({ where: { id: documentId } });
  if (!document || document.deletedAt) throw new NotFoundError("Document");
  assertTenantMatch(ctx, document.companyId);

  const storage = getStorageProvider();
  return storage.getSignedUrl(document.storageKey);
}

export async function deleteEmployeeDocument(ctx: AuthContext, companyId: string, documentId: string) {
  requirePermission(ctx, PERMISSIONS.DOCUMENT_WRITE);

  const document = await db.employeeDocument.findUnique({ where: { id: documentId } });
  if (!document) throw new NotFoundError("Document");
  assertTenantMatch(ctx, document.companyId);

  await db.employeeDocument.update({ where: { id: documentId }, data: { deletedAt: new Date() } });
  await writeAuditLog({ companyId, actorId: ctx.userId, action: "document.deleted", entityType: "EmployeeDocument", entityId: documentId, oldValue: { title: document.title } });
}
