import { ShieldAlert } from "lucide-react";
import { ButtonLink } from "@/components/ui/button-link";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

/**
 * Rendered when a page-level permission check fails. Pages render this
 * instead of throwing so the user gets a clear explanation rather than a
 * generic error screen — the service layer still throws for API routes and
 * server actions, where an explicit failure is the correct response.
 */
export function AccessDenied({
  message = "You don't have permission to view this page.",
}: {
  message?: string;
}) {
  return (
    <Card>
      <EmptyState
        icon={ShieldAlert}
        title="No access"
        description={`${message} If you think this is a mistake, contact your administrator.`}
        action={<ButtonLink href="/dashboard" size="sm">Back to dashboard</ButtonLink>}
      />
    </Card>
  );
}
