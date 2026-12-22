/**
 * Every screen a role can be given, fixed in code (docs/architecture-overview.md §4). The keys and labels must match
 * cce-admin-service's ScreenCatalog: adding or renaming a screen changes both in the same release. One tick on the
 * role's Access tab gives the screen's menu (when it has one) and the API calls it needs.
 */

export type ScreenGroup = "INSIGHTS" | "ADMIN";

export interface ScreenAction {
  key: string;
  label: string;
  /** Always on while the screen is ticked: the action cannot be switched off on its own. */
  implied?: boolean;
}

export interface Screen {
  key: string;
  label: string;
  group: ScreenGroup;
  /** False for screens that are data only (no sidebar entry). */
  hasMenu: boolean;
  hint?: string;
  /** Super Admin only: never tickable on another role. */
  locked?: boolean;
  actions?: readonly ScreenAction[];
}

export const PROTOCOLS_KEY = "admin-protocols";

export const PROTOCOL_ACTIONS: readonly ScreenAction[] = [
  { key: "admin-protocols:view", label: "View", implied: true },
  { key: "admin-protocols:upload", label: "Upload" },
  { key: "admin-protocols:retire", label: "Retire" },
  { key: "admin-protocols:reindex", label: "Reindex" },
];

export const SCREEN_CATALOG: readonly Screen[] = [
  { key: "dashboard", label: "Dashboard", group: "INSIGHTS", hasMenu: true },
  { key: "facilities", label: "Facilities", group: "INSIGHTS", hasMenu: true },
  { key: "compliance", label: "Compliance", group: "INSIGHTS", hasMenu: true, hint: "includes the protocol detail page" },
  { key: "deviations", label: "Deviations", group: "INSIGHTS", hasMenu: true },
  { key: "patients", label: "Patients", group: "INSIGHTS", hasMenu: true, hint: "list and detail" },
  { key: "events", label: "Events", group: "INSIGHTS", hasMenu: true },
  { key: "ingestion", label: "Ingestion", group: "INSIGHTS", hasMenu: true },
  { key: "practitioners", label: "Practitioners", group: "INSIGHTS", hasMenu: false },
  { key: "intelligence", label: "Intelligence", group: "INSIGHTS", hasMenu: false },
  { key: "exports", label: "Exports", group: "INSIGHTS", hasMenu: false, hint: "download needs a separate fix" },
  { key: "admin-users", label: "Users", group: "ADMIN", hasMenu: true, locked: true },
  { key: "admin-roles", label: "Roles", group: "ADMIN", hasMenu: true, locked: true },
  { key: PROTOCOLS_KEY, label: "Protocols", group: "ADMIN", hasMenu: true, actions: PROTOCOL_ACTIONS },
];

export const SCREEN_GROUPS: readonly { group: ScreenGroup; title: string }[] = [
  { group: "INSIGHTS", title: "Insights" },
  { group: "ADMIN", title: "Admin console" },
];

/** Label of a screen or action key; the key itself when this build does not know it. */
export function screenLabel(key: string): string {
  const screen = SCREEN_CATALOG.find((s) => s.key === key);
  if (screen) return screen.label;
  return PROTOCOL_ACTIONS.find((a) => a.key === key)?.label ?? key;
}

/** Every key a role can hold, in catalog order (screens, each followed by its actions). */
export const ALL_SCREEN_KEYS: readonly string[] = SCREEN_CATALOG.flatMap((s) => [s.key, ...(s.actions ?? []).map((a) => a.key)]);

/** The complete set to send: Protocols implies View, and the keys come out in catalog order. */
export function normalizeScreenKeys(keys: Iterable<string>): string[] {
  const set = new Set(keys);
  if (set.has(PROTOCOLS_KEY)) set.add("admin-protocols:view");
  const known = ALL_SCREEN_KEYS.filter((k) => set.has(k));
  const unknown = [...set].filter((k) => !ALL_SCREEN_KEYS.includes(k)).sort();
  return [...known, ...unknown];
}

/** What holds on the slowest gateway; shown under the Access tab. */
export const ACCESS_FOOTER_NOTE =
  "Changes reach users within about 5 minutes: menus when their sign-in renews or they come back to the browser tab, and data access when the gateway reloads its rules.";
