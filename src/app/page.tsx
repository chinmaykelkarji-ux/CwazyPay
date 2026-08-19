import type { Metadata } from "next";
import Link from "next/link";
import {
  Clock, CalendarCheck, Wallet, Users, BarChart3, ShieldCheck,
  ArrowRight, Check, Receipt, FileText,
} from "lucide-react";

export const metadata: Metadata = {
  title: "CwazyPay — One platform for your people, attendance and payroll",
  description:
    "CwazyPay brings HR, attendance, leave and payroll into a single system. Run payroll you can actually explain, line by line.",
};

const FEATURES = [
  {
    icon: Users,
    title: "People",
    body: "A single employee record with departments, designations, reporting lines, documents and full history — not a spreadsheet that drifts out of date.",
  },
  {
    icon: Clock,
    title: "Attendance",
    body: "Check-in and check-out, working hours, late arrivals and overtime. Corrections go through approval and never overwrite the original record.",
  },
  {
    icon: CalendarCheck,
    title: "Leave",
    body: "Configurable leave types with balances that reserve on request and only deduct on approval, so nobody is surprised by a missing day.",
  },
  {
    icon: Wallet,
    title: "Payroll",
    body: "A deterministic payroll engine. The same inputs always produce the same result, and every rupee traces back to a rule you can read.",
  },
  {
    icon: BarChart3,
    title: "Reports",
    body: "Attendance, leave and payroll reporting with CSV export, so finance and HR stop asking each other for numbers.",
  },
  {
    icon: ShieldCheck,
    title: "Security",
    body: "Role-based access enforced on the server, strict tenant isolation, and an append-only audit trail for every sensitive action.",
  },
];

const PAYROLL_POINTS = [
  "Every payslip line shows its own formula and source",
  "Loss-of-pay proration derived from real attendance",
  "Statutory rules are versioned configuration, not hard-coded law",
  "Locked payroll stays reproducible — later changes can't rewrite history",
];

export default function LandingPage() {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-50 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="text-lg font-semibold tracking-tight">
            CwazyPay
          </Link>
          <nav className="flex items-center gap-1 sm:gap-3">
            <Link href="#features" className="hidden rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground sm:block">
              Features
            </Link>
            <Link href="#payroll" className="hidden rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground sm:block">
              Payroll
            </Link>
            <Link href="#pricing" className="hidden rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground sm:block">
              Pricing
            </Link>
            <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-medium hover:bg-muted">
              Sign in
            </Link>
            <Link
              href="/signup"
              className="rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Get started
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_50%_0%,var(--accent),transparent_70%)]"
          />
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
            <div className="mx-auto max-w-3xl text-center">
              <p className="inline-flex items-center gap-2 rounded-full border bg-background px-3 py-1 text-xs font-medium text-muted-foreground">
                HR · Attendance · Payroll
              </p>
              <h1 className="mt-6 text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
                One platform for your people, attendance and payroll.
              </h1>
              <p className="mx-auto mt-5 max-w-2xl text-lg text-pretty text-muted-foreground">
                Stop reconciling three systems at the end of every month. CwazyPay connects attendance and leave straight
                through to payroll — and shows its working on every payslip.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/signup"
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  Create your company <ArrowRight className="size-4" />
                </Link>
                <Link href="/login" className="inline-flex h-11 items-center rounded-lg border px-5 text-sm font-medium hover:bg-muted">
                  Sign in
                </Link>
              </div>
              <p className="mt-4 text-xs text-muted-foreground">No credit card required. Set up your company in minutes.</p>
            </div>

            {/* Product preview */}
            <div className="mx-auto mt-16 max-w-4xl">
              <div className="rounded-2xl border bg-card p-2 shadow-sm">
                <div className="rounded-xl border bg-background p-4 sm:p-6">
                  <div className="mb-4 flex items-center gap-2">
                    <span className="size-2.5 rounded-full bg-destructive/60" />
                    <span className="size-2.5 rounded-full bg-amber-400/70" />
                    <span className="size-2.5 rounded-full bg-emerald-400/70" />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-4">
                    {[
                      { label: "Employees", value: "22" },
                      { label: "Present today", value: "19" },
                      { label: "On leave", value: "2" },
                      { label: "Net payroll", value: "₹16.7L" },
                    ].map((stat) => (
                      <div key={stat.label} className="rounded-lg border bg-card p-3">
                        <p className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">{stat.label}</p>
                        <p className="mt-1.5 text-xl font-semibold tabular-nums">{stat.value}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border bg-card p-3 sm:col-span-2">
                      <p className="text-xs font-medium text-muted-foreground">Attendance — last 14 days</p>
                      <div className="mt-3 flex h-20 items-end gap-1">
                        {[16, 18, 19, 17, 20, 21, 19, 18, 20, 22, 21, 19, 20, 19].map((v, i) => (
                          <div key={i} className="flex-1 rounded-t bg-primary/70" style={{ height: `${(v / 22) * 100}%` }} />
                        ))}
                      </div>
                    </div>
                    <div className="rounded-lg border bg-card p-3">
                      <p className="text-xs font-medium text-muted-foreground">July payroll</p>
                      <p className="mt-2 text-lg font-semibold tabular-nums">₹16,76,709</p>
                      <span className="mt-2 inline-flex rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-emerald-600/20 ring-inset dark:text-emerald-400">
                        Locked
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="border-b">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
                Everything HR runs on, in one place
              </h2>
              <p className="mt-4 text-lg text-muted-foreground">
                Six modules that share one source of truth, so attendance actually reaches payroll without a re-key.
              </p>
            </div>

            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div key={feature.title} className="rounded-xl border bg-card p-6">
                    <span className="grid size-10 place-items-center rounded-lg bg-accent text-accent-foreground">
                      <Icon className="size-5" />
                    </span>
                    <h3 className="mt-4 font-semibold">{feature.title}</h3>
                    <p className="mt-2 text-sm text-pretty text-muted-foreground">{feature.body}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Payroll deep-dive */}
        <section id="payroll" className="border-b bg-muted/30">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2">
            <div>
              <p className="text-sm font-medium text-primary">Payroll</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
                Payroll you can explain, line by line
              </h2>
              <p className="mt-4 text-lg text-muted-foreground">
                Most payroll tools give you a number. CwazyPay gives you the number and the reasoning — which is what you
                need when an employee asks why this month differs from last.
              </p>
              <ul className="mt-6 space-y-3">
                {PAYROLL_POINTS.map((point) => (
                  <li key={point} className="flex gap-3">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span className="text-sm">{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border bg-card p-6 shadow-sm">
              <div className="flex items-center justify-between border-b pb-4">
                <div>
                  <p className="font-semibold">Payslip</p>
                  <p className="text-xs text-muted-foreground">July 2026 · NWL-0006</p>
                </div>
                <Receipt className="size-5 text-muted-foreground" />
              </div>
              <div className="space-y-3 py-4 text-sm">
                {[
                  { label: "Basic Salary", value: "₹60,000", note: "Fixed monthly amount" },
                  { label: "House Rent Allowance", value: "₹24,000", note: "40% of BASIC (60,000)" },
                  { label: "Overtime", value: "₹1,412", note: "4.33 hours × ₹326.09 per hour" },
                  { label: "Provident Fund", value: "−₹1,800", note: "12% of BASIC, capped at ₹15,000 ceiling" },
                ].map((line) => (
                  <div key={line.label}>
                    <div className="flex justify-between gap-3">
                      <span>{line.label}</span>
                      <span className="tabular-nums">{line.value}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">{line.note}</p>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between rounded-lg bg-muted px-4 py-3">
                <span className="text-sm font-medium">Net salary</span>
                <span className="text-xl font-semibold tabular-nums">₹99,162</span>
              </div>
            </div>
          </div>
        </section>

        {/* Employee experience */}
        <section className="border-b">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2">
            <div className="order-2 grid gap-4 sm:grid-cols-2 lg:order-1">
              {[
                { icon: Clock, title: "Check in from anywhere", body: "One tap in, one tap out, with hours tracked automatically." },
                { icon: CalendarCheck, title: "Apply for leave", body: "See your balance before you request, not after." },
                { icon: Receipt, title: "Download payslips", body: "Every month's payslip, always available as a PDF." },
                { icon: FileText, title: "Request corrections", body: "Forgot to check in? Raise it and let your manager approve." },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="rounded-xl border bg-card p-5">
                    <Icon className="size-5 text-primary" />
                    <h3 className="mt-3 text-sm font-semibold">{item.title}</h3>
                    <p className="mt-1.5 text-sm text-muted-foreground">{item.body}</p>
                  </div>
                );
              })}
            </div>
            <div className="order-1 lg:order-2">
              <p className="text-sm font-medium text-primary">Employee portal</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
                Your team stops emailing HR for everything
              </h2>
              <p className="mt-4 text-lg text-muted-foreground">
                Employees get a portal that works on their phone, so routine questions — my balance, my payslip, my hours —
                answer themselves.
              </p>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="border-b bg-muted/30">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Straightforward pricing</h2>
              <p className="mt-4 text-lg text-muted-foreground">Per employee, per month. No setup fees or payroll-run charges.</p>
            </div>

            <div className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-3">
              {[
                { name: "Starter", price: "₹49", tagline: "Up to 25 employees", features: ["People & documents", "Attendance & leave", "Employee portal"] },
                { name: "Growth", price: "₹99", tagline: "Up to 200 employees", features: ["Everything in Starter", "Full payroll engine", "Reports & CSV export"], featured: true },
                { name: "Enterprise", price: "Custom", tagline: "200+ employees", features: ["Everything in Growth", "Custom statutory rules", "Priority support"] },
              ].map((plan) => (
                <div
                  key={plan.name}
                  className={`rounded-xl border bg-card p-6 ${plan.featured ? "ring-2 ring-primary" : ""}`}
                >
                  {plan.featured && (
                    <p className="mb-3 inline-flex rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-medium text-primary-foreground">
                      Most popular
                    </p>
                  )}
                  <h3 className="font-semibold">{plan.name}</h3>
                  <p className="mt-3 text-3xl font-semibold tabular-nums">
                    {plan.price}
                    {plan.price !== "Custom" && <span className="text-sm font-normal text-muted-foreground">/employee/mo</span>}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">{plan.tagline}</p>
                  <ul className="mt-5 space-y-2">
                    {plan.features.map((f) => (
                      <li key={f} className="flex gap-2 text-sm">
                        <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href="/signup"
                    className={`mt-6 inline-flex h-10 w-full items-center justify-center rounded-lg text-sm font-medium ${
                      plan.featured
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "border hover:bg-muted"
                    }`}
                  >
                    Get started
                  </Link>
                </div>
              ))}
            </div>
            <p className="mt-8 text-center text-xs text-muted-foreground">
              Indicative pricing for this demo build. Statutory payroll rules are configurable and should be reviewed by a
              qualified payroll professional before live use.
            </p>
          </div>
        </section>

        {/* CTA */}
        <section>
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <div className="rounded-2xl border bg-card px-6 py-14 text-center sm:px-12">
              <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
                Run your next payroll with confidence
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-lg text-muted-foreground">
                Set up your company, add your team, and see the whole month reconcile itself.
              </p>
              <Link
                href="/signup"
                className="mt-8 inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Create your company <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6">
          <p className="text-sm font-semibold">CwazyPay</p>
          <p className="text-xs text-muted-foreground">
            HR, attendance and payroll for growing teams. Built as a demonstration product.
          </p>
          <div className="flex gap-4 text-sm">
            <Link href="/login" className="text-muted-foreground hover:text-foreground">Sign in</Link>
            <Link href="/signup" className="text-muted-foreground hover:text-foreground">Sign up</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
