import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "./mocks/server";
import { mockDb } from "./mocks/handlers";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import App from "./App";
import keycloak from "./auth/keycloak";
import { renewTokenWith, setTokenMenuKeys, tokenWithMenus } from "./test-utils/token";

function LocationProbe() {
  return <div data-testid="location">{useLocation().pathname}</div>;
}

function renderApp(path = "/users") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <App />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const sidebar = () => screen.getByRole("navigation", { name: "Admin tabs" });
const linkNames = () => within(sidebar()).queryAllByRole("link").map((a) => a.textContent);
const location = () => screen.getByTestId("location").textContent;

describe("App shell — sidebar from the login token", () => {
  it("draws the tabs the token's menu keys name, in the console's fixed order (not the token's)", async () => {
    setTokenMenuKeys(["admin-protocols", "admin-users", "admin-roles"]);
    renderApp();
    expect(await within(sidebar()).findByRole("link", { name: "Users" })).toBeInTheDocument();
    expect(linkNames()).toEqual(["Home", "Users", "Roles", "Protocols"]);
    expect(within(sidebar()).getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    expect(within(sidebar()).getByRole("link", { name: "Users" })).toHaveAttribute("href", "/users");
    expect(within(sidebar()).getByRole("link", { name: "Roles" })).toHaveAttribute("href", "/roles");
    expect(within(sidebar()).getByRole("link", { name: "Protocols" })).toHaveAttribute("href", "/protocols");
  });

  it("never asks the admin service who is signed in or what the menus are (no GET /me, /me/menus, /menus)", async () => {
    let calls = 0;
    const count = () => {
      calls += 1;
      return HttpResponse.json({ data: [] });
    };
    server.use(
      http.get("*/admin/v1/me", count),
      http.get("*/admin/v1/me/menus", count),
      http.get("*/admin/v1/menus", count),
    );
    renderApp();
    await within(sidebar()).findByRole("link", { name: "Users" });
    await screen.findByRole("heading", { name: "Users" });
    expect(calls).toBe(0);
  });

  it("keeps the sidebar and the header when the admin service is down", async () => {
    server.use(
      http.all("*/admin/v1/*", () => HttpResponse.json({ error: { code: "INTERNAL", message: "down" } }, { status: 500 })),
    );
    renderApp();
    expect(await screen.findByText("jdoe")).toBeInTheDocument();
    expect(linkNames()).toEqual(["Home", "Users", "Roles", "Protocols"]);
  });

  it("shows only the tabs the token carries — a Protocols-only user sees Home and Protocols", async () => {
    setTokenMenuKeys(["admin-protocols"]);
    renderApp("/protocols");
    await within(sidebar()).findByRole("link", { name: "Protocols" });
    expect(linkNames()).toEqual(["Home", "Protocols"]);
    expect(screen.getByRole("heading", { name: "Protocols" })).toBeInTheDocument();
  });

  it("ignores what isn't this console's menus: the Insights claim, roles, keys it has no tab for", async () => {
    keycloak.tokenParsed = {
      ...tokenWithMenus(["admin-protocols", "admin-future", "dashboard", ""]),
      realm_access: { roles: ["admin-roles"] },
      cce_insights_menus: ["admin-users"],
    };
    renderApp("/admin-future");
    await within(sidebar()).findByRole("link", { name: "Protocols" });
    expect(linkNames()).toEqual(["Home", "Protocols"]);
    await waitFor(() => expect(location()).toBe("/")); // no redirect loop onto an unknown tab
  });

  it("redirects a path the user may not open to Home", async () => {
    setTokenMenuKeys(["admin-protocols"]);
    renderApp("/users");
    expect(await screen.findByRole("heading", { name: "Home" })).toBeInTheDocument();
    expect(location()).toBe("/");
  });

  it("redirects a forbidden sub-page too (a user detail URL typed by hand)", async () => {
    setTokenMenuKeys(["admin-protocols"]);
    renderApp("/users/new");
    await screen.findByRole("heading", { name: "Home" });
    expect(location()).toBe("/");
  });

  it("a user with the Protocols tab can open its sub-pages (upload, detail)", async () => {
    setTokenMenuKeys(["admin-protocols"]);
    renderApp("/protocols/new");
    expect(await screen.findByRole("heading", { name: "Upload protocol" })).toBeInTheDocument();
    expect(location()).toBe("/protocols/new");
  });

  it("a user WITHOUT the Protocols tab is redirected away from a protocol URL typed by hand", async () => {
    setTokenMenuKeys(["admin-roles"]);
    renderApp("/protocols/p-1");
    await waitFor(() => expect(location()).toBe("/"));
    expect(mockDb.protocolListCalls).toBe(0); // and Home has no Protocols card for them
  });

  it("there is no Menus tab any more: an old /menus bookmark lands on Home", async () => {
    renderApp("/menus");
    await waitFor(() => expect(location()).toBe("/"));
    expect(linkNames()).not.toContain("Menus");
  });

  it("the old Permissions tab address lands on the role's Access tab", async () => {
    renderApp("/roles/r-1/permissions");
    await waitFor(() => expect(location()).toBe("/roles/r-1"));
    expect(await screen.findByRole("link", { name: "Access" })).toBeInTheDocument();
  });

  it("shows each tab's icon beside its label, as decoration", async () => {
    renderApp("/users");
    const users = await within(sidebar()).findByRole("link", { name: "Users" });

    for (const name of ["Home", "Users", "Roles", "Protocols"]) {
      const link = within(sidebar()).getByRole("link", { name });
      expect(link.querySelector("svg"), name).not.toBeNull();
      expect(link.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    }
    expect(users).toHaveAccessibleName("Users");
  });

  it("uses Home as the landing page, for any set of tabs", async () => {
    setTokenMenuKeys(["admin-protocols", "admin-roles"]);
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "Home" })).toBeInTheDocument();
    expect(location()).toBe("/");
  });

  it("marks Home as the current page only on /, not on every page", async () => {
    renderApp("/users");
    await screen.findByRole("heading", { name: "Users" });
    expect(within(sidebar()).getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
    expect(within(sidebar()).getByRole("link", { name: "Users" })).toHaveAttribute("aria-current", "page");
  });

  it("keeps a user on a tab they are allowed to open", async () => {
    setTokenMenuKeys(["admin-roles", "admin-protocols"]);
    renderApp("/protocols");
    await screen.findByRole("heading", { name: "Protocols" });
    expect(location()).toBe("/protocols");
  });

  it("shows a 'no access' screen with Sign out, and no tabs, when the token carries none", async () => {
    setTokenMenuKeys([]);
    renderApp();
    expect(await screen.findByRole("heading", { name: /No access to the admin console/i })).toBeInTheDocument();
    expect(linkNames()).toEqual([]);
    expect(within(screen.getByRole("status")).getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });

  it("a renewed token that drops a tab takes it away, and moves the user off it", async () => {
    renderApp("/users");
    await screen.findByRole("heading", { name: "Users" });
    await screen.findByText("jdoe"); // settled: nothing else will re-render the shell

    renewTokenWith(["admin-protocols"]); // a Super Admin took the other tabs from this user's role

    expect(await screen.findByRole("heading", { name: "Home" })).toBeInTheDocument();
    expect(linkNames()).toEqual(["Home", "Protocols"]);
    expect(location()).toBe("/");
  });

  it("a renewed token that adds a tab shows it", async () => {
    setTokenMenuKeys(["admin-protocols"]);
    renderApp("/protocols");
    await within(sidebar()).findByRole("link", { name: "Protocols" });
    await screen.findByText("jdoe");

    renewTokenWith(["admin-protocols", "admin-roles"]);

    expect(await within(sidebar()).findByRole("link", { name: "Roles" })).toBeInTheDocument();
    expect(linkNames()).toEqual(["Home", "Roles", "Protocols"]);
  });

  it("a renewed token with no tabs left shows the 'no access' screen", async () => {
    renderApp();
    await within(sidebar()).findByRole("link", { name: "Users" });
    await screen.findByText("jdoe");

    renewTokenWith([]);

    expect(await screen.findByRole("heading", { name: /No access to the admin console/i })).toBeInTheDocument();
    expect(linkNames()).toEqual([]);
  });
});

describe("App shell — signed-in user", () => {
  it("shows the signed-in user from the token's preferred_username", () => {
    renderApp();
    expect(screen.getByText("jdoe")).toBeInTheDocument();
  });

  it("follows a renewed token that names another user", async () => {
    renderApp();
    expect(screen.getByText("jdoe")).toBeInTheDocument();
    act(() => {
      keycloak.tokenParsed = { ...tokenWithMenus(["admin-users"]), preferred_username: "mira" };
      keycloak.onAuthRefreshSuccess?.();
    });
    expect(await screen.findByText("mira")).toBeInTheDocument();
  });

  it("says 'unknown user' when the token has no preferred_username", () => {
    keycloak.tokenParsed = { ...tokenWithMenus(["admin-users"]), preferred_username: undefined };
    renderApp();
    expect(screen.getByText("unknown user")).toBeInTheDocument();
  });
});
