# CwazyPay

A multi-tenant HRMS covering people, attendance, leave, and payroll — built so that
every number on a payslip can be traced back to the rule that produced it.

> **Not legal or tax advice.** The bundled Indian statutory rules (PF, ESI,
> professional tax) are an *illustrative example* to demonstrate the engine's
> capability. They are versioned configuration, not verified compliance, and must be
> reviewed by a qualified payroll professional before any real-world use.

---

## Quick start

```bash
npm install
```

```bash
docker compose up -d
```

```bash
cp .env.example .env
```

Generate a session secret and put it in `.env` as `AUTH_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Then create the schema, seed the demo company, and start the app:

```bash
npm run db:migrate && npm run db:seed && npm run dev
```

Open http://localhost:3000.

### Demo logins (development only)

The seed script refuses to run when `NODE_ENV=production`, so these can never
become production accounts. All five share the password `Passw0rd!123`:

| Email | Role | What it demonstrates |
| --- | --- | --- |
| `admin@demo.cwazypay.local` | Company Admin | Everything |
| `hr@demo.cwazypay.local` | HR Manager | People + leave approval, no payroll execution |
| `payroll@demo.cwazypay.local` | Payroll Admin | Salary + payroll, no employee editing |
| `manager@demo.cwazypay.local` | Manager | Own team only |
| `employee@demo.cwazypay.local` | Employee | Self-service portal |

The demo company (Northwind Labs) seeds 22 employees, ~740 attendance records,
leave history, and a mid-year salary revision. To see the payroll engine end to
end, go to **Payroll → Payroll runs**, create a run for **July 2026**, then
calculate → approve → lock.

---

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm test` | Run the test suite |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Load demo data |
| `npm run db:studio` | Browse data in Prisma Studio |
| `npm run db:reset` | Drop and recreate the database |

---

## Architecture

```
src/
  app/
    (auth)/         sign in, sign up, password reset
    (app)/          authenticated application shell + pages
    api/            payslip PDF, report CSV, document download
    onboarding/     first-run company setup wizard
  components/       ui/ primitives + feature components
  server/
    authorization/  permission catalog, AuthContext, tenant guard
    services/       all business logic
    payroll/        payroll engine + statutory rules (pure, testable)
  lib/              db, auth, storage, validation, formatting
prisma/             schema, migrations, seed
tests/              payroll, attendance, and authorization tests
```

**Stack:** Next.js (App Router) · TypeScript · PostgreSQL · Prisma · Tailwind ·
shadcn/ui · Zod · Vitest

### Design decisions worth knowing

**Tenant isolation is enforced in the service layer.** Every tenant-owned query
takes a `companyId`, and any record fetched by id passes through
`assertTenantMatch()` before it is used. Frontend filtering is never the boundary.

**Authorization is re-checked on every call.** Permissions are read from the
database per request (not cached in a token), so revoking a permission takes
effect on the next request. `proxy.ts` only does a cookie-presence redirect for UX
— it is explicitly *not* the security boundary, because server actions are
reachable by direct POST.

**The payroll engine is a pure function.** `calculatePayroll()` has no database or
clock access: the same inputs always produce the same output. That is what makes a
locked payroll period reproducible, and it means the engine is unit-testable
without a database.

**History is never overwritten.**
- A salary change closes the previous assignment and inserts a new one; payroll
  resolves the assignment in force for the period being run, so a raise today
  cannot rewrite last month.
- An attendance correction is a separate request record holding old value, new
  value, requester, reviewer, reason, and timestamp. Approval amends the record
  and keeps the trail.
- Locked and paid payroll runs refuse recalculation and adjustment.

**Leave balance reserves before it deducts.** Submitting moves days to *pending*;
only final approval converts them to *used*, and rejection or cancellation
releases them. Weekly offs and holidays are excluded from the day count.

**Storage is provider-agnostic.** Business logic talks to a `StorageProvider`
interface. Local disk is the dev default; the same S3-compatible driver serves AWS
S3, Cloudflare R2, and Supabase Storage via configuration alone.

---

## Testing

```bash
npm test
```

63 tests covering the parts where correctness actually matters:

- **Payroll engine (25):** proration, percentage components, overtime, bonuses,
  wage ceilings, slab rules, rounding modes, determinism across repeated runs, and
  the invariants `gross = Σ earnings` and `net = gross − deductions`. Also the
  guards: no negative net, no double-applying a deduction defined in both the
  structure and statute, and rejection of impossible inputs.
- **Attendance (11):** status derivation, including that someone who actually
  worked on a holiday or weekly off is counted present rather than erased.
- **Authorization (27):** tenant isolation (including that a Company Admin of one
  tenant cannot reach another), and what each of the five roles may and may not do.

---

## Environment variables

See `.env.example`. `DATABASE_URL` and `AUTH_SECRET` are required; storage and SMTP
settings are only needed when moving off the local-disk and console-log defaults.

## Deployment notes

Deployable to Vercel with a hosted Postgres (Neon/Supabase) and object storage.
Before production use:

1. Set `STORAGE_PROVIDER` to `s3`/`r2`/`supabase` — local disk is not durable.
2. Configure SMTP; without it, notification emails are logged to the console.
3. Have the statutory rule set reviewed and configured for your jurisdiction.
4. Encrypt bank and tax identifiers at rest — the schema stores them as plain
   columns today, with access already gated behind `employee:read_sensitive`.
