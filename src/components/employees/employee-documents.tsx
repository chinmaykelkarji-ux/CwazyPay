"use client";

import { useActionState, useTransition } from "react";
import { Trash2, FileText, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import type { ActionState } from "@/types/action-state";

type Document = {
  id: string;
  title: string;
  type: string;
  createdAt: Date;
};

const DOCUMENT_TYPES = [
  { id: "ID_PROOF", label: "ID proof" },
  { id: "ADDRESS_PROOF", label: "Address proof" },
  { id: "OFFER_LETTER", label: "Offer letter" },
  { id: "EXPERIENCE_LETTER", label: "Experience letter" },
  { id: "CERTIFICATE", label: "Certificate" },
  { id: "BANK_DOCUMENT", label: "Bank document" },
  { id: "OTHER", label: "Other" },
];

export function EmployeeDocuments({
  documents,
  uploadAction,
  deleteAction,
  canWrite,
}: {
  documents: Document[];
  uploadAction: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  deleteAction: (documentId: string) => Promise<void>;
  canWrite: boolean;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(uploadAction, null);
  const [, startTransition] = useTransition();

  return (
    <div className="space-y-4">
      {canWrite && (
        <Card>
          <CardContent className="pt-6">
            <form action={formAction} className="flex flex-wrap items-end gap-3">
              {state?.error && <p className="w-full rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}
              <div className="space-y-2">
                <Label htmlFor="doc-title">Title</Label>
                <Input id="doc-title" name="title" required className="w-48" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="doc-type">Type</Label>
                <select id="doc-type" name="type" className="h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                  {DOCUMENT_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="doc-file">File</Label>
                <Input id="doc-file" name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" required className="w-64" />
              </div>
              <Button type="submit" disabled={pending}>
                <Upload className="size-4" /> {pending ? "Uploading…" : "Upload"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="divide-y p-0">
          {documents.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">No documents uploaded yet.</p>}
          {documents.map((doc) => (
            <div key={doc.id} className="flex items-center justify-between px-4 py-3">
              <a href={`/api/documents/view/${doc.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 hover:underline">
                <FileText className="size-4 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">{doc.title}</p>
                  <p className="text-xs text-muted-foreground">{doc.type.replaceAll("_", " ")}</p>
                </div>
              </a>
              {canWrite && (
                <Button variant="ghost" size="icon" onClick={() => startTransition(() => deleteAction(doc.id))}>
                  <Trash2 className="size-4 text-muted-foreground" />
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
