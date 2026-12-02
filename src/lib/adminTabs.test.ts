import { describe, expect, it } from "vitest";
import { Bars3Icon, DocumentTextIcon, ShieldCheckIcon, UsersIcon } from "@heroicons/react/24/outline";
import { ADMIN_TABS, adminTabsFor } from "./adminTabs";

const labels = (keys: string[]) => adminTabsFor(keys).map((tab) => tab.label);

describe("the admin console's fixed tab list", () => {
  it("is Users, Roles, Menus, Protocols — keys, paths and order as decided", () => {
    expect(ADMIN_TABS.map(({ key, label, path }) => ({ key, label, path }))).toEqual([
      { key: "admin-users", label: "Users", path: "/users" },
      { key: "admin-roles", label: "Roles", path: "/roles" },
      { key: "admin-menus", label: "Menus", path: "/menus" },
      { key: "admin-protocols", label: "Protocols", path: "/protocols" },
    ]);
    expect(ADMIN_TABS.map((tab) => tab.icon)).toEqual([UsersIcon, ShieldCheckIcon, Bars3Icon, DocumentTextIcon]);
  });
});

describe("adminTabsFor (the sidebar from the token's menu keys)", () => {
  it("keeps the fixed order whatever order the keys come in", () => {
    expect(labels(["admin-protocols", "admin-users", "admin-menus", "admin-roles"])).toEqual(["Users", "Roles", "Menus", "Protocols"]);
    expect(labels(["admin-protocols", "admin-roles"])).toEqual(["Roles", "Protocols"]);
  });

  it("shows only the tabs held", () => {
    expect(labels(["admin-protocols"])).toEqual(["Protocols"]);
    expect(labels([])).toEqual([]);
  });

  it("ignores keys it has no tab for: Insights pages, tabs from a later release, duplicates", () => {
    expect(labels(["dashboard", "admin-future", "admin-roles", "admin-roles"])).toEqual(["Roles"]);
  });
});
