import Keycloak, { type KeycloakTokenParsed } from "keycloak-js";

// Mandatory login, no bypass flag (unlike cce-insights-ui's VITE_AUTH_ENABLED) —
// see docs/architecture-overview.md §1.
const keycloak = new Keycloak({
  url: import.meta.env.VITE_KEYCLOAK_URL || `${window.location.origin}/auth`,
  realm: import.meta.env.VITE_KEYCLOAK_REALM,
  clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID || "cce-admin-ui",
});

/**
 * The access-token claim with this console's menu keys. cce-admin-service copies the menus of all the user's roles onto
 * the user, and a mapper on the cce-admin-ui client puts them into the token. See docs/architecture-overview.md §4.
 */
export const ADMIN_MENUS_CLAIM = "cce_admin_menus";

/**
 * The menu keys a parsed access token carries for this console: the values of `cce_admin_menus` (a list; Keycloak sends a
 * single string for one value when the mapper is not multi-valued). Anything that is not a non-empty string is ignored.
 */
export function menuKeysFromToken(token: KeycloakTokenParsed | undefined): string[] {
  const claim: unknown = token?.[ADMIN_MENUS_CLAIM];
  const values = Array.isArray(claim) ? claim : claim === undefined || claim === null ? [] : [claim];
  return values.filter((value): value is string => typeof value === "string" && value.length > 0);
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
