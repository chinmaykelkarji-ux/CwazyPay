"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Menu, LogOut, Bell } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { AppSidebarNav } from "./app-sidebar-nav";
import { logoutAction } from "@/app/(auth)/actions";
import { NAV_SECTIONS } from "./nav-config";
import { filterNavByPermissions } from "./filter-nav";
import type { PermissionCode } from "@/server/authorization/permissions";

type CurrentUser = {
  name: string;
  email: string;
  companyName: string;
  roleLabels: string[];
};

export function AppShell({
  permissions,
  isSuperAdmin,
  user,
  unreadCount,
  children,
}: {
  permissions: PermissionCode[];
  isSuperAdmin: boolean;
  user: CurrentUser;
  unreadCount: number;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  // Icon components can't cross the server->client prop boundary (they are
  // functions, not serializable RSC payload), so the nav config — which
  // holds icon component references — is imported and filtered here on the
  // client, using only the plain serializable permission list from the server.
  const items = useMemo(
    () => filterNavByPermissions(NAV_SECTIONS, new Set(permissions), isSuperAdmin),
    [permissions, isSuperAdmin],
  );
  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex min-h-svh">
      <aside className="hidden w-64 shrink-0 flex-col border-r bg-background md:flex">
        <div className="flex h-14 items-center border-b px-4">
          <Link href="/dashboard" className="text-base font-semibold tracking-tight">
            CwazyPay
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto py-3">
          <AppSidebarNav items={items} />
        </div>
        <div className="border-t px-4 py-3 text-xs text-muted-foreground">{user.companyName}</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-background px-4">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              render={
                <Button variant="ghost" size="icon" className="md:hidden">
                  <Menu className="size-5" />
                </Button>
              }
            />
            <SheetContent side="left" className="w-64 p-0">
              <SheetTitle className="flex h-14 items-center border-b px-4 text-base font-semibold">CwazyPay</SheetTitle>
              <div className="py-3">
                <AppSidebarNav items={items} onNavigate={() => setMobileOpen(false)} />
              </div>
            </SheetContent>
          </Sheet>

          <div className="flex-1" />

          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
            nativeButton={false}
            render={
              <Link href="/notifications">
                <Bell className="size-5" />
                {unreadCount > 0 && (
                  <Badge className="absolute -right-1 -top-1 h-4 min-w-4 justify-center rounded-full px-1 text-[10px]">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </Badge>
                )}
              </Link>
            }
          />

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button className="flex items-center gap-2 rounded-full">
                  <Avatar className="size-8">
                    <AvatarFallback>{initials || "U"}</AvatarFallback>
                  </Avatar>
                </button>
              }
            />
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <p className="font-medium">{user.name}</p>
                <p className="truncate text-xs font-normal text-muted-foreground">{user.email}</p>
                <p className="mt-1 text-xs font-normal text-muted-foreground">{user.roleLabels.join(", ")}</p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem nativeButton={false} render={<Link href="/profile">Profile</Link>} />
              <DropdownMenuSeparator />
              <form action={logoutAction}>
                <button type="submit" className="flex w-full items-center gap-2 px-2 py-1.5 text-sm text-destructive">
                  <LogOut className="size-4" /> Sign out
                </button>
              </form>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <main className="flex-1 overflow-y-auto bg-muted/20 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
