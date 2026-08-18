import { NextResponse } from "next/server";
import { requireCompanyContext } from "@/server/authorization/context";
import { getDocumentDownloadUrl } from "@/server/services/document.service";
import { toSafeError } from "@/lib/errors";

/**
 * Provider-agnostic document link: resolves the doc, re-checks permission
 * and tenant, then redirects to whatever URL the active storage provider
 * produces (a local app route in dev, a time-limited signed URL in prod).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const ctx = await requireCompanyContext();
    const url = await getDocumentDownloadUrl(ctx, ctx.companyId, id);
    return NextResponse.redirect(new URL(url, _request.url));
  } catch (err) {
    const safe = toSafeError(err);
    return NextResponse.json({ error: safe.message }, { status: safe.status });
  }
}
