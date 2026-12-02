import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "./mocks/server";
import { mockDb } from "./mocks/handlers";
import { render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import App from "./App";
import keycloak from "./auth/keycloak";
import { renewTokenWith, setTokenMenuKeys, tokenWithClientRoles } from "./test-utils/token";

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
    setTokenMenuKeys(["admin-protocols", "admin-menus", "admin-users", "admin-roles"]);
    renderApp();
    expect(await within(sidebar()).findByRole("link", { name: "Users" })).toBeInTheDocument();
    expect(linkNames()).toEqual(["Users", "Roles", "Menus", "Protocols"]);
    expect(within(sidebar()).getByRole("link", { name: "Users" })).toHaveAttribute("href", "/users");
    expect(within(sidebar()).getByRole("link", { name: "Roles" })).toHaveAttribute("href", "/roles");
    expect(within(sidebar()).getByRole("link", { name: "Menus" })).toHaveAttribute("href", "/menus");
    expect(within(sidebar()).getByRole("link", { name: "Protocols" })).toHaveAttribute("href", "/protocols");
  });

  it("never asks the admin service for the menus (no GET /me/menus)", async () => {
    let menuCalls = 0;
    server.use(
      http.get("*/admin/v1/me/menus", () => {
        menuCalls += 1;
        return HttpResponse.json({ data: [] });
      }),
    );
    renderApp();
    await within(sidebar()).findByRole("link", { name: "Users" });
    await screen.findByText("jdoe"); // the profile call has been answered too
    expect(menuCalls).toBe(0);
  });

  it("keeps the sidebar when the admin service is down — only the header says the profile failed", async () => {
    server.use(
      http.get("*/admin/v1/me", () => HttpResponse.json({ error: { code: "INTERNAL", message: "down" } }, { status: 500 })),
    );
    renderApp();
    expect(await screen.findByText(/Could not load your profile/)).toBeInTheDocument();
    expect(linkNames()).toEqual(["Users", "Roles", "Menus", "Protocols"]);
  });

  it("shows only the tabs the token carries — a Protocols-only user sees just Protocols", async () => {
    setTokenMenuKeys(["admin-protocols"]);
    renderApp("/protocols");
    await within(sidebar()).findByRole("link", { name: "Protocols" });
    expect(linkNames()).toEqual(["Protocols"]);
    expect(screen.getByRole("heading", { name: "Protocols" })).toBeInTheDocument();
  });

  it("ignores roles that aren't this console's menus: other clients, no menu- prefix, keys it has no tab for", async () => {
    keycloak.tokenParsed = {
      ...tokenWithClientRoles(["menu-admin-protocols", "menu-admin-future", "menu-dashboard", "admin-users", "menu-"]),
      realm_access: { roles: ["menu-admin-roles"] },
    };
    keycloak.tokenParsed.resource_access!["cce-insights-ui"] = { roles: ["menu-admin-users", "menu-dashboard"] };
    renderApp("/");
    await within(sidebar()).findByRole("link", { name: "Protocols" });
    expect(linkNames()).toEqual(["Protocols"]);
    await waitFor(() => expect(location()).toBe("/protocols")); // no redirect loop onto an unknown tab
  });

  it("redirects a path the user may not open to their first allowed tab", async () => {
    setTokenMenuKeys(["admin-protocols"]);
    renderApp("/users");
    expect(await screen.findByRole("heading", { name: "Protocols" })).toBeInTheDocument();
    expect(location()).toBe("/protocols");
  });

  it("redirects a forbidden sub-page too (a user detail URL typed by hand)", async () => {
    setTokenMenuKeys(["admin-protocols"]);
    renderApp("/users/new");
    await screen.findByRole("heading", { name: "Protocols" });
    expect(location()).toBe("/protocols");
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
    await waitFor(() => expect(location()).toBe("/roles"));
    expect(mockDb.protocolListCalls).toBe(0);
  });

  it("the Menus tab opens the read-only list of pages", async () => {
    renderApp("/menus");
    expect(await screen.findByRole("rowgroup", { name: "Insights" })).toBeInTheDocument();
    expect(screen.getByRole("rowgroup", { name: "Admin console" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Edit/ })).not.toBeInTheDocument();
    expect(within(screen.getByRole("main")).queryAllByRole("button")).toEqual([]); // nothing to edit or arrange
  });

  it("an old bookmark to a menu's edit form lands on the Menus list", async () => {
    renderApp("/menus/m-a4");
    await screen.findByRole("rowgroup", { name: "Insights" });
    expect(location()).toBe("/menus");
  });

  it("shows each tab's icon beside its label, as decoration", async () => {
    renderApp("/users");
    const users = await within(sidebar()).findByRole("link", { name: "Users" });

    for (const name of ["Users", "Roles", "Menus", "Protocols"]) {
      const link = within(sidebar()).getByRole("link", { name });
      expect(link.querySelector("svg"), name).not.toBeNull();
      expect(link.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    }
    expect(users).toHaveAccessibleName("Users");
  });

  it("uses the first allowed tab as the landing page", async () => {
    setTokenMenuKeys(["admin-protocols", "admin-roles"]);
    renderApp("/");
    await waitFor(() => expect(location()).toBe("/roles"));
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

    expect(await screen.findByRole("heading", { name: "Protocols" })).toBeInTheDocument();
    expect(linkNames()).toEqual(["Protocols"]);
    expect(location()).toBe("/protocols");
  });

  it("a renewed token that adds a tab shows it", async () => {
    setTokenMenuKeys(["admin-protocols"]);
    renderApp("/protocols");
    await within(sidebar()).findByRole("link", { name: "Protocols" });
    await screen.findByText("jdoe");

    renewTokenWith(["admin-protocols", "admin-roles"]);

    expect(await within(sidebar()).findByRole("link", { name: "Roles" })).toBeInTheDocument();
    expect(linkNames()).toEqual(["Roles", "Protocols"]);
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
  it("shows the real signed-in user from GET /me once it resolves", async () => {
    renderApp();
    expect(await screen.findByText("jdoe")).toBeInTheDocument();
    expect(screen.getByText("(SUPER_ADMIN)")).toBeInTheDocument();
  });

  it("explains a 403 (no local admin account) instead of saying 'Not signed in'", async () => {
    server.use(
      http.get("*/admin/v1/me", () =>
        HttpResponse.json({ error: { code: "FORBIDDEN", message: "No local user" } }, { status: 403 }),
      ),
    );
    renderApp();
    expect(await screen.findByText(/has no access to the admin console/i)).toBeInTheDocument();
  });

  it("shows 'no roles' for a user with an empty role list", async () => {
    server.use(
      http.get("*/admin/v1/me", () =>
        HttpResponse.json({ data: { id: "u-9", username: "norole", roles: [], facilityScope: null } }),
      ),
    );
    renderApp();
    expect(await screen.findByText("norole")).toBeInTheDocument();
    expect(screen.getByText("(no roles)")).toBeInTheDocument();
  });
});
