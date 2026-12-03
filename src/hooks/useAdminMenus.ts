import { useMemo, useSyncExternalStore } from "react";
import { getMenuKeys, subscribeToken } from "../auth/keycloak";
import { adminTabsFor, type AdminTab } from "../lib/adminTabs";

/**
 * The tabs this console shows the signed-in person: the fixed list in lib/adminTabs.ts, filtered by the menu keys in
 * their login token. No call to the admin service. Re-renders when the token is renewed (every few minutes, and when the
 * browser tab comes back into view), so a tab another admin added or took away shows then.
 */
export function useAdminMenus(): AdminTab[] {
  const menuKeys = useSyncExternalStore(subscribeToken, getMenuKeys);
  return useMemo(() => adminTabsFor(menuKeys), [menuKeys]);
}
