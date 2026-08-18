import type { NavItem } from "./nav-config";
import type { PermissionCode } from "@/server/authorization/permissions";

export function filterNavByPermissions(items: NavItem[], permissions: Set<PermissionCode>, isSuperAdmin: boolean): NavItem[] {
  const can = (code?: PermissionCode) => isSuperAdmin || !code || permissions.has(code);

  const mapped: (NavItem | null)[] = items.map((item) => {
    const children = item.children ? item.children.filter((c) => can(c.permission)) : undefined;
    if (item.children && children && children.length === 0) return null;
    if (!item.children && !can(item.permission)) return null;
    return { ...item, children };
  });

  return mapped.filter((item): item is NavItem => item !== null);
}
