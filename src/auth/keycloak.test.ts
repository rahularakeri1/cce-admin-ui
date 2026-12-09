import { afterEach, describe, expect, it, vi } from "vitest";
import keycloak, { ADMIN_MENUS_CLAIM, getMenuKeys, menuKeysFromToken, subscribeToken } from "./keycloak";
import { tokenWithMenus } from "../test-utils/token";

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
  it("takes the values of cce_admin_menus and nothing else", () => {
    const token = tokenWithMenus(["admin-users", "admin-protocols"]);
    expect(menuKeysFromToken(token)).toEqual(["admin-users", "admin-protocols"]);
  });

  it("ignores the Insights claim and roles, even when they look like menus", () => {
    const token = tokenWithMenus(["admin-roles"]);
    token.realm_access = { roles: ["admin-users"] };
    token.cce_insights_menus = ["admin-users"];
    expect(menuKeysFromToken(token)).toEqual(["admin-roles"]);
  });

  it("reads a single string as one key, and skips empty or non-string values", () => {
    expect(menuKeysFromToken({ [ADMIN_MENUS_CLAIM]: "admin-protocols" })).toEqual(["admin-protocols"]);
    expect(menuKeysFromToken({ [ADMIN_MENUS_CLAIM]: ["admin-users", "", 7, null] })).toEqual(["admin-users"]);
  });

  it("is empty for no token or no claim", () => {
    expect(menuKeysFromToken(undefined)).toEqual([]);
    expect(menuKeysFromToken({ preferred_username: "jdoe" })).toEqual([]);
    expect(menuKeysFromToken({ [ADMIN_MENUS_CLAIM]: null })).toEqual([]);
  });

  it("does not depend on the client the user signs in through (a test copy)", async () => {
    vi.stubEnv("VITE_KEYCLOAK_CLIENT_ID", "cce-admin-ui-menus");
    const mod = await freshModule();
    mod.default.tokenParsed = tokenWithMenus(["admin-roles"]);
    expect(mod.getMenuKeys()).toEqual(["admin-roles"]);
  });

  it("getMenuKeys reads the current token and keeps the same array while the keys don't change", () => {
    keycloak.tokenParsed = tokenWithMenus(["admin-users", "admin-roles"]);
    const first = getMenuKeys();
    expect(first).toEqual(["admin-users", "admin-roles"]);

    keycloak.tokenParsed = tokenWithMenus(["admin-users", "admin-roles"]); // renewed, same keys
    expect(getMenuKeys()).toBe(first);

    keycloak.tokenParsed = tokenWithMenus(["admin-users"]);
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
