import { act } from "@testing-library/react";
import type { KeycloakTokenParsed } from "keycloak-js";
import keycloak, { MENU_ROLES_CLIENT } from "../auth/keycloak";
import { ADMIN_TABS } from "../lib/adminTabs";

/** Every admin tab's menu key — what a SUPER_ADMIN's token carries (the default test user, see test-setup.ts). */
export const ALL_ADMIN_MENU_KEYS: readonly string[] = ADMIN_TABS.map((tab) => tab.key);

/** A parsed access token shaped like Keycloak's, with `roles` on the menu-roles client (and some unrelated roles). */
export function tokenWithClientRoles(roles: readonly string[], client: string = MENU_ROLES_CLIENT): KeycloakTokenParsed {
  return {
    sub: "u-1",
    preferred_username: "jdoe",
    realm_access: { roles: ["SUPER_ADMIN", "default-roles-cce", "offline_access"] },
    resource_access: {
      [client]: { roles: [...roles] },
      account: { roles: ["manage-account", "view-profile"] },
    },
  };
}

/** Signs the test user in with a token carrying these menu keys (as `menu-<key>` roles). */
export function setTokenMenuKeys(keys: readonly string[]): void {
  keycloak.tokenParsed = tokenWithClientRoles(keys.map((key) => `menu-${key}`));
}

/** What keycloak-js does on a renewal: store the new token, then call onAuthRefreshSuccess. */
export function renewTokenWith(keys: readonly string[]): void {
  act(() => {
    setTokenMenuKeys(keys);
    keycloak.onAuthRefreshSuccess?.();
  });
}
