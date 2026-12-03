import { afterEach, describe, expect, it, vi } from "vitest";
import keycloak, { getMenuKeys, MENU_ROLES_CLIENT, menuKeysFromToken, subscribeToken } from "./keycloak";
import { tokenWithClientRoles } from "../test-utils/token";

/** A fresh copy of the module (and its Keycloak instance), so module state such as the focus throttle starts clean. */
async function freshModule() {
  vi.resetModules();
  return import("./keycloak");
}

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  delete (document as { visibilityState?: unknown }).visibilityState; // back to jsdom's own
});

describe("menu keys from the access token", () => {
  it("takes the menu- roles of the menu-roles client, without the prefix, and nothing else", () => {
    const token = tokenWithClientRoles(["menu-admin-users", "uma_protection", "menu-admin-protocols", "menu-"]);
    expect(menuKeysFromToken(token)).toEqual(["admin-users", "admin-protocols"]);
  });

  it("ignores other clients and realm roles, even when they look like menus", () => {
    const token = tokenWithClientRoles(["menu-admin-roles"]);
    token.realm_access = { roles: ["menu-admin-users"] };
    token.resource_access!["cce-insights-ui"] = { roles: ["menu-dashboard", "menu-admin-menus"] };
    expect(menuKeysFromToken(token)).toEqual(["admin-roles"]);
  });

  it("is empty for no token, no resource_access, or no entry for the client", () => {
    expect(menuKeysFromToken(undefined)).toEqual([]);
    expect(menuKeysFromToken({ preferred_username: "jdoe" })).toEqual([]);
    expect(menuKeysFromToken(tokenWithClientRoles(["menu-admin-users"], "cce-insights-ui"))).toEqual([]);
  });

  it("reads the client it is given", () => {
    const token = tokenWithClientRoles(["menu-admin-protocols"], "cce-admin-ui-menus");
    expect(menuKeysFromToken(token, "cce-admin-ui-menus")).toEqual(["admin-protocols"]);
  });

  it("reads client cce-admin-ui unless VITE_MENU_ROLES_CLIENT names another", async () => {
    expect(MENU_ROLES_CLIENT).toBe("cce-admin-ui");

    vi.stubEnv("VITE_MENU_ROLES_CLIENT", "cce-admin-ui-copy");
    const mod = await freshModule();
    expect(mod.MENU_ROLES_CLIENT).toBe("cce-admin-ui-copy");
    mod.default.tokenParsed = tokenWithClientRoles(["menu-admin-roles"], "cce-admin-ui-copy");
    expect(mod.getMenuKeys()).toEqual(["admin-roles"]);
  });

  it("signing in through another client (a test copy) still reads the menus on cce-admin-ui", async () => {
    vi.stubEnv("VITE_KEYCLOAK_CLIENT_ID", "cce-admin-ui-menus");
    const mod = await freshModule();
    expect(mod.MENU_ROLES_CLIENT).toBe("cce-admin-ui");
  });

  it("getMenuKeys reads the current token and keeps the same array while the keys don't change", () => {
    keycloak.tokenParsed = tokenWithClientRoles(["menu-admin-users", "menu-admin-roles"]);
    const first = getMenuKeys();
    expect(first).toEqual(["admin-users", "admin-roles"]);

    keycloak.tokenParsed = tokenWithClientRoles(["menu-admin-users", "menu-admin-roles"]); // renewed, same keys
    expect(getMenuKeys()).toBe(first);

    keycloak.tokenParsed = tokenWithClientRoles(["menu-admin-users"]);
    expect(getMenuKeys()).toEqual(["admin-users"]);
    expect(getMenuKeys()).not.toBe(first);
  });
});

describe("token change notifications", () => {
  it("tells subscribers after sign-in and after every renewal, until they unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToken(listener);

    keycloak.onAuthSuccess?.();
    keycloak.onAuthRefreshSuccess?.();
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    keycloak.onAuthRefreshSuccess?.();
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe("renewing the token when the tab comes back into view", () => {
  it("forces a renewal (updateToken(-1)) when the tab is visible", async () => {
    const mod = await freshModule();
    const update = vi.spyOn(mod.default, "updateToken").mockResolvedValue(true);
    setVisibility("visible");

    mod.renewTokenOnFocus();
    expect(update).toHaveBeenCalledExactlyOnceWith(-1);
  });

  it("does nothing while the tab is hidden", async () => {
    const mod = await freshModule();
    const update = vi.spyOn(mod.default, "updateToken").mockResolvedValue(true);
    setVisibility("hidden");

    mod.renewTokenOnFocus();
    expect(update).not.toHaveBeenCalled();
  });

  it("renews at most once every 30 seconds", async () => {
    const mod = await freshModule();
    const update = vi.spyOn(mod.default, "updateToken").mockResolvedValue(true);
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    setVisibility("visible");

    mod.renewTokenOnFocus();
    now.mockReturnValue(1_000_000 + mod.FOCUS_RENEWAL_MIN_GAP_MS - 1);
    mod.renewTokenOnFocus();
    expect(update).toHaveBeenCalledTimes(1);

    now.mockReturnValue(1_000_000 + mod.FOCUS_RENEWAL_MIN_GAP_MS);
    mod.renewTokenOnFocus();
    expect(update).toHaveBeenCalledTimes(2);
  });

  it("signs in again when the renewal fails", async () => {
    const mod = await freshModule();
    vi.spyOn(mod.default, "updateToken").mockRejectedValue(new Error("session ended"));
    const login = vi.spyOn(mod.default, "login").mockResolvedValue(undefined);
    setVisibility("visible");

    mod.renewTokenOnFocus();
    await vi.waitFor(() => expect(login).toHaveBeenCalledOnce());
  });

  it("initAuth listens for the tab coming back and keeps the 60-second renewal; logout stops both", async () => {
    vi.useFakeTimers();
    const mod = await freshModule();
    vi.spyOn(mod.default, "init").mockResolvedValue(true);
    vi.spyOn(mod.default, "logout").mockResolvedValue(undefined);
    const update = vi.spyOn(mod.default, "updateToken").mockResolvedValue(true);
    setVisibility("visible");

    await mod.initAuth();
    document.dispatchEvent(new Event("visibilitychange"));
    expect(update).toHaveBeenLastCalledWith(-1);

    vi.advanceTimersByTime(60_000);
    expect(update).toHaveBeenLastCalledWith(70);
    expect(update).toHaveBeenCalledTimes(2);

    mod.logout();
    vi.advanceTimersByTime(mod.FOCUS_RENEWAL_MIN_GAP_MS + 60_000);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(update).toHaveBeenCalledTimes(2);
  });
});
