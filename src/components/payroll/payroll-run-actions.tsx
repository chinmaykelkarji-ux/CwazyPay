"use client";

import { useTransition } from "react";
import { Calculator, CheckCircle2, Lock, Banknote, Undo2, XCircle } from "lucide-react";
import { toast } from "sonner";
import {
  calculatePayrollRunAction,
  approvePayrollRunAction,
  revertPayrollRunAction,
  lockPayrollRunAction,
  markPaidAction,
  cancelPayrollRunAction,
} from "@/app/(app)/payroll/actions";
import { Button } from "@/components/ui/button";

export function PayrollRunActions({
  runId,
  status,
  canRun,
  canApprove,
  canLock,
}: {
  runId: string;
  status: string;
  canRun: boolean;
  canApprove: boolean;
  canLock: boolean;
}) {
  const [pending, startTransition] = useTransition();

  function run(fn: () => Promise<unknown>, success: string) {
    startTransition(async () => {
      try {
        await fn();
        toast.success(success);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "That action could not be completed.");
      }
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      {canRun && (status === "DRAFT" || status === "REVIEW") && (
        <Button
          disabled={pending}
          onClick={() =>
            run(async () => {
              const result = await calculatePayrollRunAction(runId);
              if (result.skipped.length > 0) {
                toast.warning(`${result.skipped.length} employee(s) skipped — no salary assigned.`);
              }
            }, "Payroll calculated.")
          }
        >
          <Calculator className="size-4" /> {status === "REVIEW" ? "Recalculate" : "Calculate payroll"}
        </Button>
      )}

      {canApprove && status === "REVIEW" && (
        <Button disabled={pending} onClick={() => run(() => approvePayrollRunAction(runId), "Payroll approved.")}>
          <CheckCircle2 className="size-4" /> Approve
        </Button>
      )}

      {canApprove && status === "APPROVED" && (
        <Button variant="outline" disabled={pending} onClick={() => run(() => revertPayrollRunAction(runId), "Sent back to review.")}>
          <Undo2 className="size-4" /> Back to review
        </Button>
      )}

      {canLock && status === "APPROVED" && (
        <Button disabled={pending} onClick={() => run(() => lockPayrollRunAction(runId), "Payroll locked and payslips generated.")}>
          <Lock className="size-4" /> Lock &amp; generate payslips
        </Button>
      )}

      {canLock && status === "LOCKED" && (
        <Button disabled={pending} onClick={() => run(() => markPaidAction(runId), "Payroll marked as paid.")}>
          <Banknote className="size-4" /> Mark as paid
        </Button>
      )}

      {canApprove && (status === "DRAFT" || status === "REVIEW") && (
        <Button variant="destructive" disabled={pending} onClick={() => run(() => cancelPayrollRunAction(runId), "Payroll run cancelled.")}>
          <XCircle className="size-4" /> Cancel run
        </Button>
      )}
    </div>
  );
}
