import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/server/authorization/context";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  // Redirect away from the auth pages only when the session actually
  // validates against the database. Checking cookie presence alone (as the
  // proxy would) loops forever on a stale cookie.
  const ctx = await getAuthContext();
  if (ctx) redirect("/dashboard");

  return <AuthShell>{children}</AuthShell>;
}

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col bg-muted/30">
      <header className="border-b bg-background px-6 py-4">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          CwazyPay
        </Link>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
