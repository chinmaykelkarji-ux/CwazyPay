"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

/**
 * Safety net for anything a page didn't handle. Next strips error details in
 * production, so this deliberately shows a generic message and the digest
 * rather than attempting to surface the underlying error — leaking stack
 * traces or database messages to users is exactly what the error-handling
 * rules forbid.
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-xl py-10">
      <Card>
        <EmptyState
          icon={AlertTriangle}
          title="Something went wrong"
          description="This page couldn't be loaded. You can try again, or head back to your dashboard."
          action={
            <div className="flex gap-2">
              <Button onClick={reset} size="sm">Try again</Button>
              <ButtonLink href="/dashboard" variant="outline" size="sm">Back to dashboard</ButtonLink>
            </div>
          }
        />
        {error.digest && (
          <p className="pb-6 text-center text-xs text-muted-foreground">
            Reference: <code>{error.digest}</code>
          </p>
        )}
      </Card>
    </div>
  );
}
