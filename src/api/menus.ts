import { request } from "./client";

export type ConsoleName = "INSIGHTS" | "ADMIN";

/**
 * One page a role can be given, from GET /menus. The list is fixed in cce-admin-service's code (MenuCatalog) and changes
 * only with a release: there is no id and no on/off switch, and nothing here can be edited.
 */
export interface Menu {
  /** Permanent key; in Keycloak the page is the client role `menu-<menuKey>`. */
  menuKey: string;
  /** INSIGHTS = cce-insights-ui's sidebar; ADMIN = this console's own tabs. */
  console: ConsoleName;
  label: string;
  path: string;
  icon: string | null;
  /** Position within its console. */
  sortOrder: number;
}

/**
 * The admin tabs only a SUPER_ADMIN may hold — the server answers 409 for any other role, so the Menus tab
 * greys them out. Protocols (admin-protocols) is deliberately assignable to other roles. Mirrors
 * cce-admin-service's RoleService.SUPER_ADMIN_ONLY_TABS.
 */
export const SUPER_ADMIN_ONLY_MENU_KEYS: ReadonlySet<string> = new Set(["admin-users", "admin-roles", "admin-menus"]);

/** The whole list, read-only: the Insights pages first, then the admin tabs, each in sidebar order. */
export async function listMenus(): Promise<Menu[]> {
  return (await request<Menu[]>("/menus")).data;
}
