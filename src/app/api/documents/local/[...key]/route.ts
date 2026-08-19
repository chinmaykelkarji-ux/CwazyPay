import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { db } from "@/lib/db";
import { requireCompanyContext } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { toSafeError } from "@/lib/errors";

/**
 * Dev-only file server for the local storage driver. Re-derives the
 * document row from the storage key and re-checks tenant + permission
 * before streaming bytes — a signed S3/R2 URL would enforce this via the
 * bucket policy instead, but local disk has no such gate of its own.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  try {
    const { key } = await params;
    const storageKey = key.map(decodeURIComponent).join("/");

    const ctx = await requireCompanyContext();
    if (!ctx.isSuperAdmin && !ctx.permissions.has(PERMISSIONS.DOCUMENT_READ)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const document = await db.employeeDocument.findFirst({ where: { storageKey, companyId: ctx.companyId, deletedAt: null } });
    if (!document) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const baseDir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.STORAGE_LOCAL_DIR || "./.data/uploads");
    const filePath = path.resolve(/*turbopackIgnore: true*/ baseDir, storageKey);
    // Trailing separator matters: a bare startsWith would also accept a
    // sibling directory whose name merely begins with the base path.
    if (!filePath.startsWith(baseDir + path.sep)) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const data = await fs.readFile(filePath);
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": document.mimeType || "application/octet-stream",
        "Content-Disposition": `inline; filename="${document.title.replace(/"/g, "")}"`,
      },
    });
  } catch (err) {
    const safe = toSafeError(err);
    return NextResponse.json({ error: safe.message }, { status: safe.status });
  }
}
