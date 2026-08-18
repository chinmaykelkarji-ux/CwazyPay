import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireCompanyContext } from "@/server/authorization/context";
import { getCompany } from "@/server/services/company.service";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";

export const metadata: Metadata = { title: "Set up your company — CwazyPay" };

export default async function OnboardingPage() {
  const ctx = await requireCompanyContext();
  const company = await getCompany(ctx.companyId);

  if (company.onboardingDone) {
    redirect("/dashboard");
  }

  return (
    <div className="mx-auto flex min-h-svh max-w-2xl flex-col justify-center px-4 py-12">
      <OnboardingWizard company={company} startStep={company.onboardingStep} />
    </div>
  );
}
