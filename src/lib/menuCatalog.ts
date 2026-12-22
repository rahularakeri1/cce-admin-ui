/**
 * Every menu a role can be given, fixed in code (docs/architecture-overview.md §4). The keys and labels must match
 * cce-admin-service's MenuCatalog: adding or renaming a menu changes both in the same release. In Keycloak a role's
 * menus are its attribute `cce_menus`, a list of these keys.
 */

export type ConsoleName = "INSIGHTS" | "ADMIN";

export interface Menu {
  /** Permanent key, stored in a role's `cce_menus` attribute and in the users' menu claims. */
  menuKey: string;
  /** INSIGHTS = cce-insights-ui's sidebar; ADMIN = this console's own tabs. */
  console: ConsoleName;
  label: string;
  path: string;
  icon: string;
  /** Position within its console. */
  sortOrder: number;
}

/** The Insights menus first, then the admin tabs, each in sidebar order. */
export const MENU_CATALOG: readonly Menu[] = [
  { menuKey: "dashboard", console: "INSIGHTS", label: "Dashboard", path: "/", icon: "ChartBarIcon", sortOrder: 1 },
  { menuKey: "facilities", console: "INSIGHTS", label: "Facilities", path: "/facilities", icon: "BuildingOffice2Icon", sortOrder: 2 },
  { menuKey: "compliance", console: "INSIGHTS", label: "Compliance", path: "/compliance", icon: "ClipboardDocumentCheckIcon", sortOrder: 3 },
  { menuKey: "deviations", console: "INSIGHTS", label: "Deviations", path: "/deviations", icon: "ExclamationTriangleIcon", sortOrder: 4 },
  { menuKey: "patients", console: "INSIGHTS", label: "Patients", path: "/compliance/patients", icon: "ClipboardDocumentCheckIcon", sortOrder: 5 },
  { menuKey: "events", console: "INSIGHTS", label: "Events", path: "/events", icon: "SignalIcon", sortOrder: 6 },
  { menuKey: "ingestion", console: "INSIGHTS", label: "Ingestion", path: "/ingestion", icon: "CogIcon", sortOrder: 7 },
  { menuKey: "admin-users", console: "ADMIN", label: "Users", path: "/users", icon: "UsersIcon", sortOrder: 1 },
  { menuKey: "admin-roles", console: "ADMIN", label: "Roles", path: "/roles", icon: "ShieldCheckIcon", sortOrder: 2 },
  { menuKey: "admin-protocols", console: "ADMIN", label: "Protocols", path: "/protocols", icon: "DocumentTextIcon", sortOrder: 3 },
];

/** Each menu by its key, for labelling a role's menu keys. */
export const MENUS_BY_KEY: ReadonlyMap<string, Menu> = new Map(MENU_CATALOG.map((m) => [m.menuKey, m]));

/**
 * The admin tabs only a SUPER_ADMIN may hold — the server answers 409 for any other role, so the role's Access tab
 * never offers them. Protocols (admin-protocols) is deliberately assignable to other roles. Mirrors
 * cce-admin-service's RoleService.SUPER_ADMIN_ONLY_TABS.
 */
export const SUPER_ADMIN_ONLY_MENU_KEYS: ReadonlySet<string> = new Set(["admin-users", "admin-roles"]);
