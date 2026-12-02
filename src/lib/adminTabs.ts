import type { ComponentType, SVGProps } from "react";
import { Bars3Icon, DocumentTextIcon, ShieldCheckIcon, UsersIcon } from "@heroicons/react/24/outline";

export interface AdminTab {
  /** The menu key; the person's token carries it as the role `menu-<key>` on the menu-roles client. */
  key: string;
  label: string;
  path: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
}

/**
 * This console's tabs, in sidebar order. Labels, icons and order are fixed here, in code (docs/architecture-overview.md
 * §3); Keycloak only decides WHICH of them a person sees. The keys match cce-admin-service's MenuCatalog.
 */
export const ADMIN_TABS: readonly AdminTab[] = [
  { key: "admin-users", label: "Users", path: "/users", icon: UsersIcon },
  { key: "admin-roles", label: "Roles", path: "/roles", icon: ShieldCheckIcon },
  { key: "admin-menus", label: "Menus", path: "/menus", icon: Bars3Icon },
  { key: "admin-protocols", label: "Protocols", path: "/protocols", icon: DocumentTextIcon },
];

/**
 * The tabs a person holding these menu keys sees, always in the fixed order above (never the token's order). Keys this
 * build has no tab for — an Insights page, a tab from a later release — are ignored.
 */
export function adminTabsFor(menuKeys: readonly string[]): AdminTab[] {
  const held = new Set(menuKeys);
  return ADMIN_TABS.filter((tab) => held.has(tab.key));
}
