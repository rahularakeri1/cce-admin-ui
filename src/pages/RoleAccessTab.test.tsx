import { describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { mockDb } from "../mocks/handlers";
import RoleDetailPage from "./RoleDetailPage";
import RoleAccessTab from "./RoleAccessTab";
import { ACCESS_FOOTER_NOTE } from "../lib/screenCatalog";

function renderAt(roleId = "r-2") {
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
      <MemoryRouter initialEntries={[`/roles/${roleId}`]}>
        <Routes>
          <Route path="/roles/:id" element={<RoleDetailPage />}>
            <Route index element={<RoleAccessTab />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function seed(partial: Partial<(typeof mockDb.access)[string]>) {
  mockDb.access["r-2"] = { screenKeys: [], otherRules: [], incomplete: [], outOfStep: false, ...partial };
}

const saveButton = () => screen.getByRole("button", { name: /^(Save|Saving…)$/ });
const row = (label: string) => screen.getByLabelText(label).closest("li") as HTMLElement;

describe("RoleAccessTab", () => {
  it("shows the screens in two groups with ticks and a status from the response", async () => {
    seed({ screenKeys: ["dashboard", "compliance", "admin-protocols", "admin-protocols:view", "admin-protocols:upload"], incomplete: ["compliance"] });
    renderAt();

    expect(await screen.findByRole("heading", { name: "Insights" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Admin console" })).toBeInTheDocument();
    expect(screen.getByLabelText("Dashboard")).toBeChecked();
    expect(screen.getByLabelText("Patients")).not.toBeChecked();
    expect(within(row("Dashboard")).getByText("Allowed")).toBeInTheDocument();
    expect(within(row("Patients")).getByText("Not allowed")).toBeInTheDocument();
    expect(within(row("Compliance")).getByText("Partly allowed")).toBeInTheDocument();
    expect(within(row("Compliance")).getByText(/includes the protocol detail page/)).toBeInTheDocument();
    expect(within(row("Patients")).getByText("list and detail")).toBeInTheDocument();
    expect(within(row("Practitioners")).getByText(/no menu: data only/)).toBeInTheDocument();
    expect(within(row("Exports")).getByText(/download needs a separate fix/)).toBeInTheDocument();
    expect(screen.getByLabelText("Upload")).toBeChecked();
    expect(screen.getByLabelText("Retire")).not.toBeChecked();
    expect(screen.getByLabelText("View")).toBeChecked();
    expect(screen.getByLabelText("View")).toBeDisabled();
    expect(screen.getByText(ACCESS_FOOTER_NOTE)).toBeInTheDocument();
  });

  it("keeps Save off until something differs, then sends the COMPLETE set and shows the summary", async () => {
    seed({ screenKeys: ["dashboard"] });
    renderAt();
    const user = userEvent.setup();
    await screen.findByLabelText("Dashboard");
    expect(saveButton()).toBeDisabled();

    await user.click(screen.getByLabelText("Patients"));
    expect(saveButton()).toBeEnabled();
    expect(screen.getByText("Changes: + Patients")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Patients"));
    expect(saveButton()).toBeDisabled();

    await user.click(screen.getByLabelText("Patients"));
    await user.click(saveButton());
    await waitFor(() => expect(mockDb.lastAccessPut).not.toBeNull());
    expect(mockDb.lastAccessPut!.body.screenKeys).toEqual(["dashboard", "patients"]); // untouched dashboard included
    await waitFor(() => expect(saveButton()).toBeDisabled());
    expect(within(row("Patients")).getByText("Allowed")).toBeInTheDocument();
  });

  it("ticking an action ticks Protocols (and View); unticking Protocols clears the actions", async () => {
    seed({});
    renderAt();
    const user = userEvent.setup();
    await screen.findByLabelText("Protocols");

    await user.click(screen.getByLabelText("Upload"));
    expect(screen.getByLabelText("Protocols")).toBeChecked();
    expect(screen.getByLabelText("View")).toBeChecked();
    expect(screen.getByText("Changes: + Protocols, + Upload")).toBeInTheDocument();

    await user.click(screen.getByLabelText("Reindex"));
    await user.click(screen.getByLabelText("Protocols")); // off
    expect(screen.getByLabelText("Upload")).not.toBeChecked();
    expect(screen.getByLabelText("Reindex")).not.toBeChecked();
    expect(screen.getByLabelText("View")).not.toBeChecked();
    expect(saveButton()).toBeDisabled(); // back to what was loaded

    await user.click(screen.getByLabelText("Protocols"));
    await user.click(saveButton());
    await waitFor(() => expect(mockDb.lastAccessPut).not.toBeNull());
    expect(mockDb.lastAccessPut!.body.screenKeys).toEqual(["admin-protocols", "admin-protocols:view"]);
  });

  it("locks Users and Roles: no tick box, with the reason", async () => {
    seed({});
    renderAt();
    await screen.findByLabelText("Dashboard");
    expect(screen.queryByLabelText("Users")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Roles")).not.toBeInTheDocument();
    expect(screen.getAllByText("Super Admin only: cannot be given to this role")).toHaveLength(2);
  });

  it("lists other API rules and sends a removed one in removeRules", async () => {
    seed({
      screenKeys: ["dashboard"],
      otherRules: [
        { httpMethod: "GET", uriPattern: "/v1/insights/facilities/**", description: null, category: null },
        { httpMethod: "POST", uriPattern: "/v1/keep/**", description: null, category: null },
      ],
    });
    renderAt();
    const user = userEvent.setup();
    await screen.findByLabelText("Dashboard");
    expect(screen.getByText("/v1/keep/**")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove GET /v1/insights/facilities/**" }));
    expect(screen.getByText(/Changes: − 1 other API rule/)).toBeInTheDocument();
    await user.click(saveButton());

    await waitFor(() => expect(mockDb.lastAccessPut).not.toBeNull());
    expect(mockDb.lastAccessPut!.body).toEqual({
      screenKeys: ["dashboard"],
      removeRules: [{ httpMethod: "GET", uriPattern: "/v1/insights/facilities/**" }],
    });
    await waitFor(() => expect(screen.queryByText("/v1/insights/facilities/**")).not.toBeInTheDocument());
    expect(screen.getByText("/v1/keep/**")).toBeInTheDocument();
  });

  it.each([
    ["ROLE_IN_USE", 409, /Users still hold this role/],
    ["ADMIN_MENU_SUPER_ADMIN_ONLY", 409, /only be given to Super Admin/],
    ["SCREEN_NOT_FOUND", 404, /doesn't know one of these screens/],
    ["VALIDATION_ERROR", 400, /bad shape/],
    ["SYSTEM_ROLE_IMMUTABLE", 409, /system role/],
  ])("shows %s under the list and keeps the unsaved ticks", async (code, status, text) => {
    seed({ screenKeys: ["dashboard"] });
    renderAt();
    const user = userEvent.setup();
    await screen.findByLabelText("Dashboard");
    await user.click(screen.getByLabelText("Patients"));
    mockDb.failNext = { status, code, message: "bad shape" };
    await user.click(saveButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(screen.getByLabelText("Patients")).toBeChecked();
    expect(saveButton()).toBeEnabled();
  });

  it("a 502 shows the shared Keycloak notice and keeps the ticks", async () => {
    seed({});
    renderAt();
    const user = userEvent.setup();
    await screen.findByLabelText("Dashboard");
    await user.click(screen.getByLabelText("Events"));
    mockDb.failNext = { status: 502, code: "KEYCLOAK_ERROR", message: "down" };
    await user.click(saveButton());

    expect(await screen.findByText(/nothing was saved/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Events")).toBeChecked();
  });

  it("says a ticked screen is partly allowed and that Save completes it", async () => {
    seed({ screenKeys: ["patients", "events"], incomplete: ["patients", "events"] });
    renderAt();
    await screen.findByLabelText("Patients");
    expect(within(row("Patients")).getByText("Partly allowed")).toBeInTheDocument();
    expect(screen.getByText("Save will complete data access for: Patients, Events")).toBeInTheDocument();
  });

  it("shows the out-of-step banner and Repair saves the current screens again", async () => {
    seed({ screenKeys: ["dashboard", "facilities"], outOfStep: true });
    renderAt();
    const user = userEvent.setup();
    expect(await screen.findByText(/not in step with this role's screens/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Repair" }));
    await waitFor(() => expect(mockDb.lastAccessPut).not.toBeNull());
    expect(mockDb.lastAccessPut!.body.screenKeys).toEqual(["dashboard", "facilities"]);
    await waitFor(() => expect(screen.queryByText(/not in step/)).not.toBeInTheDocument());
  });

  it("has no banner when the role is in step", async () => {
    seed({ screenKeys: ["dashboard"] });
    renderAt();
    await screen.findByLabelText("Dashboard");
    expect(screen.queryByRole("button", { name: "Repair" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Save will complete/)).not.toBeInTheDocument();
  });

  it("a system role shows everything ticked and locked, with no Save and no Remove", async () => {
    renderAt("r-1");
    expect(await screen.findByText(/Super Admin holds every screen/)).toBeInTheDocument();
    for (const label of ["Dashboard", "Exports", "Protocols", "Upload", "Reindex"]) {
      expect(screen.getByLabelText(label)).toBeChecked();
      expect(screen.getByLabelText(label)).toBeDisabled();
    }
    expect(screen.queryByRole("button", { name: /^Save/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remove/ })).not.toBeInTheDocument();
    expect(screen.getByText(ACCESS_FOOTER_NOTE)).toBeInTheDocument();
  });

  it("states the 5-minute footer note exactly", async () => {
    seed({});
    renderAt();
    expect(await screen.findByText(
      "Changes reach users within about 5 minutes: menus when their sign-in renews or they come back to the browser tab, and data access when the gateway reloads its rules.",
    )).toBeInTheDocument();
  });
});
