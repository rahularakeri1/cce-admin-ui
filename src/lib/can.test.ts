import { describe, expect, it } from "vitest";
import { canDo } from "./can";
import { adminTabsFor } from "./adminTabs";

const WITH_ACTIONS = ["admin-protocols", "admin-protocols:view", "admin-protocols:upload"];

describe("canDo", () => {
  it("answers yes only for the actions the token holds", () => {
    expect(canDo(WITH_ACTIONS, "admin-protocols:upload")).toBe(true);
    expect(canDo(WITH_ACTIONS, "admin-protocols:retire")).toBe(false);
    expect(canDo(WITH_ACTIONS, "admin-protocols:reindex")).toBe(false);
  });

  it("LEGACY: Protocols without :view answers yes to every Protocols action", () => {
    for (const a of ["upload", "retire", "reindex"]) expect(canDo(["admin-protocols"], `admin-protocols:${a}`)).toBe(true);
  });

  it("answers no to everything without Protocols, and does not stretch the legacy rule to other keys", () => {
    expect(canDo(["admin-users"], "admin-protocols:upload")).toBe(false);
    expect(canDo([], "admin-protocols:upload")).toBe(false);
    expect(canDo(["admin-protocols"], "admin-users")).toBe(false);
  });

  it("the tab list ignores action keys", () => {
    expect(adminTabsFor(["admin-protocols:upload", "admin-protocols:view"])).toEqual([]);
    expect(adminTabsFor(WITH_ACTIONS).map((t) => t.key)).toEqual(["admin-protocols"]);
  });
});
