import { describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { http, HttpResponse } from "msw";
import { server } from "../mocks/server";
import { mockDb } from "../mocks/handlers";
import RoleDetailPage, { RoleMenusTab } from "./RoleDetailPage";
import RolePermissionsTab from "./RolePermissionsTab";

function renderAt(path: string) {
  mockDb.roles.push({
    id: "r-2",
    name: "FACILITY_ADMIN",
    displayName: "Facility Administrator",
    description: null,
    isSystem: false,
    createdAt: "",
    updatedAt: "",
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/roles/:id" element={<RoleDetailPage />}>
            <Route index element={<RoleMenusTab />} />
            <Route path="permissions" element={<RolePermissionsTab />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const saveButton = () => screen.getByRole("button", { name: /^(Save|Saving…)$/ });

describe("RoleDetailPage — Menus tab", () => {
  it("lists the full catalog as checkboxes, with the role's saved selection ticked", async () => {
    mockDb.roleMenus["r-2"] = ["dashboard"];
    renderAt("/roles/r-2");

    expect(await screen.findByRole("heading", { name: /Facility Administrator/ })).toBeInTheDocument();
    expect(await screen.findByLabelText(/Dashboard/)).toBeChecked();
    expect(screen.getByLabelText(/Facilities/)).not.toBeChecked();
    expect(screen.getByLabelText(/Compliance/)).not.toBeChecked();
  });

  it("keeps Save disabled until the selection actually differs from what was fetched", async () => {
    mockDb.roleMenus["r-2"] = ["dashboard"];
    renderAt("/roles/r-2");
    const user = userEvent.setup();
    await screen.findByLabelText(/Dashboard/);

    expect(saveButton()).toBeDisabled();
    await user.click(screen.getByLabelText(/Facilities/));
    expect(saveButton()).toBeEnabled();
    await user.click(screen.getByLabelText(/Facilities/)); // back to the fetched set
    expect(saveButton()).toBeDisabled();
  });

  it("sends the COMPLETE set of menu keys on save and is disabled again straight after", async () => {
    mockDb.roleMenus["r-2"] = ["dashboard"];
    renderAt("/roles/r-2");
    const user = userEvent.setup();
    await screen.findByLabelText(/Dashboard/);

    await user.click(screen.getByLabelText(/Facilities/));
    await user.click(saveButton());

    await waitFor(() => expect(mockDb.lastMenusPut).not.toBeNull());
    expect(mockDb.lastMenusPut!.body).toEqual({ menuKeys: ["dashboard", "facilities"] }); // untouched dashboard included
    await waitFor(() => expect(saveButton()).toBeDisabled());
    expect(screen.getByLabelText(/Dashboard/)).toBeChecked();
    expect(screen.getByLabelText(/Facilities/)).toBeChecked();
  });

  it("can clear every menu by saving an empty set", async () => {
    mockDb.roleMenus["r-2"] = ["dashboard"];
    renderAt("/roles/r-2");
    const user = userEvent.setup();
    await user.click(await screen.findByLabelText(/Dashboard/));
    await user.click(saveButton());

    await waitFor(() => expect(mockDb.lastMenusPut?.body.menuKeys).toEqual([]));
  });

  it("ticks from the role's menu keys, including an admin tab", async () => {
    mockDb.roleMenus["r-2"] = ["facilities", "admin-protocols"];
    renderAt("/roles/r-2");

    expect(await screen.findByLabelText(/Facilities/)).toBeChecked();
    expect(screen.getByLabelText(/Protocols/)).toBeChecked();
    expect(screen.getByLabelText(/Dashboard/)).not.toBeChecked();
  });

  it("says near Save when a change reaches people's menus", async () => {
    renderAt("/roles/r-2");
    await screen.findByLabelText(/Dashboard/);
    expect(
      screen.getByText(/People see a change in their menus within about 5 minutes, .*or as soon as they sign in again/),
    ).toBeInTheDocument();
  });

  it("shows a Keycloak failure on save (502) and keeps the unsaved selection", async () => {
    mockDb.failNext = { status: 502, code: "KEYCLOAK_SYNC_FAILED", message: "Keycloak could not be updated; nothing was changed" };
    renderAt("/roles/r-2");
    const user = userEvent.setup();
    await user.click(await screen.findByLabelText(/Facilities/));
    await user.click(saveButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("Keycloak could not be updated; nothing was changed");
    expect(screen.getByLabelText(/Facilities/)).toBeChecked();
    expect(saveButton()).toBeEnabled();
  });

  it("shows the server's error and keeps the unsaved selection when save fails", async () => {
    server.use(
      http.put("*/admin/v1/roles/:id/menus", () =>
        HttpResponse.json({ error: { code: "MENU_NOT_FOUND", message: "No menu with key x" } }, { status: 404 }),
      ),
    );
    renderAt("/roles/r-2");
    const user = userEvent.setup();
    await user.click(await screen.findByLabelText(/Compliance/));
    await user.click(saveButton());

    expect(await screen.findByText(/No menu with key x/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Compliance/)).toBeChecked();
    expect(saveButton()).toBeEnabled();
  });

  it("routes the Permissions tab to the real permissions editor", async () => {
    renderAt("/roles/r-2/permissions");
    expect(await screen.findByText("No permissions yet.")).toBeInTheDocument();
  });

  it("says so when the role does not exist", async () => {
    renderAt("/roles/r-404");
    expect(await screen.findByText("Role not found.")).toBeInTheDocument();
  });
});

describe("RoleDetailPage — Menus tab, admin tab rules (Milestone 7)", () => {
  it("groups the catalog under Insights and Admin console", async () => {
    renderAt("/roles/r-2");
    await screen.findByLabelText(/Dashboard/);

    const insights = within(screen.getByRole("region", { name: "Insights" }));
    const admin = within(screen.getByRole("region", { name: "Admin console" }));
    expect(insights.getByLabelText(/Dashboard/)).toBeInTheDocument();
    expect(insights.queryByLabelText(/Users/)).not.toBeInTheDocument();
    expect(admin.getAllByRole("checkbox")).toHaveLength(4);
  });

  it("greys out Users, Roles and Menus on a custom role, but leaves Protocols tickable", async () => {
    renderAt("/roles/r-2");
    await screen.findByLabelText(/Dashboard/);

    for (const label of [/^Users/, /^Roles/, /^Menus/]) {
      expect(screen.getByLabelText(label)).toBeDisabled();
      expect(screen.getByLabelText(label)).not.toBeChecked();
    }
    expect(screen.getAllByText("Super Admin only")).toHaveLength(3);
    expect(screen.getByLabelText(/Protocols/)).toBeEnabled();
  });

  it("lets a custom role take the Protocols tab and sends it in the complete set", async () => {
    mockDb.roleMenus["r-2"] = ["dashboard"];
    renderAt("/roles/r-2");
    const user = userEvent.setup();
    await screen.findByLabelText(/Dashboard/);

    await user.click(screen.getByLabelText(/Protocols/));
    await user.click(saveButton());

    await waitFor(() => expect(mockDb.lastMenusPut?.body.menuKeys).toEqual(["admin-protocols", "dashboard"]));
    expect(saveButton()).toBeDisabled();
  });

  it("shows every menu ticked and locked on SUPER_ADMIN, with a note and no Save button", async () => {
    mockDb.roleMenus["r-1"] = mockDb.menus.map((m) => m.menuKey);
    renderAt("/roles/r-1");
    await screen.findByLabelText(/Dashboard/);

    for (const box of screen.getAllByRole("checkbox")) {
      expect(box).toBeChecked();
      expect(box).toBeDisabled();
    }
    // all four admin tabs plus every insights menu in the catalog say so
    expect(screen.getAllByText("Always on for Super Admin")).toHaveLength(mockDb.menus.length);
    expect(screen.getByText("Super Admin sees every menu, so nothing here can be turned off.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Save$/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/People see a change in their menus/)).not.toBeInTheDocument(); // nothing to save
  });

  it("another role keeps its insights menus editable and has a Save button", async () => {
    mockDb.roleMenus["r-2"] = ["dashboard"];
    renderAt("/roles/r-2");
    await screen.findByLabelText(/Dashboard/);

    expect(screen.getByLabelText(/Facilities/)).toBeEnabled();
    expect(saveButton()).toBeInTheDocument();
    expect(screen.queryByText(/Super Admin sees every menu/)).not.toBeInTheDocument();
  });

  it("shows the server's 409 inline if it refuses a save the UI let through", async () => {
    mockDb.roleMenus["r-2"] = ["dashboard"];
    server.use(
      http.put("*/admin/v1/roles/:id/menus", () =>
        HttpResponse.json(
          { error: { code: "ADMIN_MENU_SUPER_ADMIN_ONLY", message: "Users can only be assigned to SUPER_ADMIN" } },
          { status: 409 },
        ),
      ),
    );
    renderAt("/roles/r-2");
    const user = userEvent.setup();
    await screen.findByLabelText(/Dashboard/);

    await user.click(screen.getByLabelText(/Facilities/));
    await user.click(saveButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(/can only be assigned to SUPER_ADMIN/);
  });
});
