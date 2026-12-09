import Keycloak, { type KeycloakTokenParsed } from "keycloak-js";

// Mandatory login, no bypass flag (unlike cce-insights-ui's VITE_AUTH_ENABLED) —
// see docs/architecture-overview.md §1.
const keycloak = new Keycloak({
  url: import.meta.env.VITE_KEYCLOAK_URL || `${window.location.origin}/auth`,
  realm: import.meta.env.VITE_KEYCLOAK_REALM,
  clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID || "cce-admin-ui",
});

/**
 * The Keycloak client whose roles name this console's tabs (`menu-admin-users`, …). Kept apart from the login client
 * (VITE_KEYCLOAK_CLIENT_ID) because a test copy of that client (e.g. `cce-admin-ui-menus`) may be used to sign in while
 * the menu roles stay on `cce-admin-ui`. See docs/architecture-overview.md §4.
 */
export const MENU_ROLES_CLIENT: string = import.meta.env.VITE_MENU_ROLES_CLIENT || "cce-admin-ui";

/** A menu role is named `menu-<menu key>`; any other role on the client is not a menu. */
const MENU_ROLE_PREFIX = "menu-";

/**
 * The menu keys a parsed access token carries for one client: its roles under `resource_access[client].roles` that
 * start with `menu-`, with the prefix taken off (`menu-admin-users` → `admin-users`). Keycloak puts them there itself,
 * from the composite console roles the person holds.
 */
export function menuKeysFromToken(token: KeycloakTokenParsed | undefined, client: string = MENU_ROLES_CLIENT): string[] {
  const roles = token?.resource_access?.[client]?.roles ?? [];
  return roles
    .filter((role) => role.startsWith(MENU_ROLE_PREFIX) && role.length > MENU_ROLE_PREFIX.length)
    .map((role) => role.slice(MENU_ROLE_PREFIX.length));
}

// ---- token changes, for React (useSyncExternalStore) -----------------------------------------------------------------

const listeners = new Set<() => void>();

function notifyTokenChanged() {
  listeners.forEach((listener) => listener());
}

// keycloak-js sets the new token first, then calls these: once after sign-in, and after every renewal.
keycloak.onAuthSuccess = notifyTokenChanged;
keycloak.onAuthRefreshSuccess = notifyTokenChanged;

/** Calls `listener` whenever the access token changes (sign-in, renewal). Returns the unsubscribe function. */
export function subscribeToken(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let lastParsed: KeycloakTokenParsed | undefined;
let lastMenuKeys: readonly string[] = [];

/**
 * The signed-in person's menu keys from the current access token. Returns the SAME array until the keys really change
 * (a renewal that brings the same keys keeps it), so React only re-renders when there is something new to draw.
 */
export function getMenuKeys(): readonly string[] {
  const parsed = keycloak.tokenParsed;
  if (parsed !== lastParsed) {
    lastParsed = parsed;
    const keys = menuKeysFromToken(parsed);
    const same = keys.length === lastMenuKeys.length && keys.every((key, i) => key === lastMenuKeys[i]);
    if (!same) lastMenuKeys = keys;
  }
  return lastMenuKeys;
}

// ---- sign-in and renewal ---------------------------------------------------------------------------------------------

/** A tab coming back into view renews the token at most this often. */
export const FOCUS_RENEWAL_MIN_GAP_MS = 30_000;

let refreshIntervalId: number | undefined;
let lastFocusRenewal = Number.NEGATIVE_INFINITY;

function loginAgain() {
  // Renewal failed (session ended, Keycloak unreachable) — sign in again rather than run on a stale or expired token.
  void keycloak.login();
}

/**
 * When the browser tab becomes visible again, renew the token straight away (`updateToken(-1)` forces it), so a menu
 * change made while the person was away shows as soon as they come back. At most once per 30 s, so flicking between
 * tabs doesn't hammer Keycloak.
 */
export function renewTokenOnFocus(): void {
  if (document.visibilityState !== "visible") return;
  const now = Date.now();
  if (now - lastFocusRenewal < FOCUS_RENEWAL_MIN_GAP_MS) return;
  lastFocusRenewal = now;
  keycloak.updateToken(-1).catch(loginAgain);
}

export async function initAuth(): Promise<void> {
  await keycloak.init({
    onLoad: "login-required",
    pkceMethod: "S256",
  });

  // Renews the token shortly before it expires (it is only refreshed when it has under 70 s left).
  refreshIntervalId = window.setInterval(() => {
    keycloak.updateToken(70).catch(loginAgain);
  }, 60_000);
  document.addEventListener("visibilitychange", renewTokenOnFocus);
}

export function getToken(): string | undefined {
  return keycloak.token;
}

export function getUsername(): string | undefined {
  return keycloak.tokenParsed?.preferred_username;
}

/** The signed-in user's Keycloak id (the token's `sub`), the same id the admin service uses for users. */
export function getUserId(): string | undefined {
  return keycloak.tokenParsed?.sub;
}

export function logout(): void {
  if (refreshIntervalId) {
    window.clearInterval(refreshIntervalId);
  }
  document.removeEventListener("visibilitychange", renewTokenOnFocus);
  keycloak.logout();
}

export default keycloak;
