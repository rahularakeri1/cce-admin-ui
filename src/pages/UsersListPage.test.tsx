import { describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { http, HttpResponse } from "msw";
import { server } from "../mocks/server";
import { mockDb, type MockUser } from "../mocks/handlers";
import UsersListPage from "./UsersListPage";

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <UsersListPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function Address() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <div data-testid="address">{location.pathname + location.search}</div>
      <button type="button" onClick={() => navigate(-1)}>
        Back
      </button>
    </>
  );
}

/** The page at an address, with the address shown (and a Back button), as Home's links open it. */
function renderAt(address: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[address]}>
        <UsersListPage />
        <Address />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const address = () => screen.getByTestId("address").textContent;

let n = 0;
function addUser(over: Partial<MockUser> = {}): MockUser {
  n += 1;
  const u: MockUser = {
    id: `u-${100 + n}`,
    username: `user${n}`,
    email: `user${n}@example.org`,
    firstName: `First${n}`,
    lastName: `Last${n}`,
    status: "ACTIVE",
    roles: [],
    facilityScope: null,
    attention: null,
    createdAt: new Date(2026, 10, 1, 10, n).toISOString(),
    ...over,
  };
  mockDb.users.push(u);
  return u;
}

describe("UsersListPage", () => {
  it("lists users with their roles, facility and status", async () => {
    addUser({ firstName: "Mira", lastName: "Live", roles: ["FACILITY_ADMIN", "DATA_OPS"], facilityScope: "Kigali" });
    renderPage();

    const row = (await screen.findByText("Mira Live")).closest("tr")!;
    expect(within(row).getByText("FACILITY_ADMIN")).toBeInTheDocument();
    expect(within(row).getByText("DATA_OPS")).toBeInTheDocument();
    expect(within(row).getByText("Kigali")).toBeInTheDocument();
    expect(within(row).getByText("ACTIVE")).toBeInTheDocument();
  });

  it("names a person by their username when they have no first or last name", async () => {
    addUser({ username: "nameless.one", firstName: null, lastName: null });
    addUser({ username: "solo.name", firstName: "Solo", lastName: null });
    renderPage();

    const nameless = (await screen.findByRole("link", { name: "nameless.one" })).closest("tr")!;
    expect(within(nameless).getAllByText("nameless.one")).toHaveLength(1); // not repeated under the link
    const solo = screen.getByRole("link", { name: "Solo" }).closest("tr")!;
    expect(within(solo).getByText("solo.name")).toBeInTheDocument(); // a named person keeps the username underneath
  });

  it("shows what needs attention from Keycloak — one badge per state — and nothing for healthy users", async () => {
    addUser({ firstName: "Pend", lastName: "Ing", attention: "INVITE_PENDING" });
    addUser({ firstName: "Exp", lastName: "Ired", attention: "INVITE_EXPIRED" });
    addUser({ firstName: "Res", lastName: "Et", attention: "RESET_PENDING" });
    addUser({ firstName: "Un", lastName: "Verified", attention: "EMAIL_UNVERIFIED" });
    addUser({ firstName: "All", lastName: "Good" });
    renderPage();

    const row = async (name: string) => (await screen.findByText(name)).closest("tr")!;
    expect(within(await row("Pend Ing")).getByText("Invitation pending")).toBeInTheDocument();
    expect(within(await row("Exp Ired")).getByText("Invite expired")).toBeInTheDocument();
    expect(within(await row("Res Et")).getByText("Password reset pending")).toBeInTheDocument();
    expect(within(await row("Un Verified")).getByText("Email not verified")).toBeInTheDocument();
    expect(within(await row("All Good")).queryByText(/pending|expired|not verified/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Last login")).not.toBeInTheDocument(); // replaced by the Attention column
  });

  it("filters by status and by search, sending the filters to the server", async () => {
    addUser({ firstName: "Zoltan", lastName: "Kovacs" });
    addUser({ firstName: "Ina", lastName: "Ctive", status: "INACTIVE" });
    renderPage();
    const user = userEvent.setup();
    await screen.findByText("Zoltan Kovacs");

    await user.selectOptions(screen.getByLabelText("Status"), "INACTIVE");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(screen.queryByText("Zoltan Kovacs")).not.toBeInTheDocument());
    expect(screen.getByText("Ina Ctive")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(await screen.findByText("Zoltan Kovacs")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Search"), "kovacs");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(screen.queryByText("Ina Ctive")).not.toBeInTheDocument());
    expect(screen.getByText("Zoltan Kovacs")).toBeInTheDocument();
  });

  it("filters by role using the role picker", async () => {
    mockDb.roles.push({ id: "r-7", name: "DATA_OPS", displayName: "Data ops", description: null, isSystem: false, createdAt: "", updatedAt: "" });
    addUser({ firstName: "Has", lastName: "DataOps", roles: ["DATA_OPS"] });
    addUser({ firstName: "No", lastName: "Roles" });
    renderPage();
    const user = userEvent.setup();
    await screen.findByText("Has DataOps");
    await screen.findByRole("option", { name: "DATA_OPS" });

    await user.selectOptions(screen.getByLabelText("Role"), "DATA_OPS");
    await user.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() => expect(screen.queryByText("No Roles")).not.toBeInTheDocument());
    expect(screen.getByText("Has DataOps")).toBeInTheDocument();
  });

  it("paginates on the server: 20 per page, Next/Previous, correct range text", async () => {
    for (let i = 0; i < 25; i++) addUser();
    renderPage();
    const user = userEvent.setup();

    expect(await screen.findByText("Showing 1–20 of 25")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(21); // header + 20
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Showing 21–25 of 25")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(6); // header + 5
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(await screen.findByText("Showing 1–20 of 25")).toBeInTheDocument();
  });

  it("shows an empty state when nothing matches", async () => {
    renderPage();
    expect(await screen.findByText("No users match these filters.")).toBeInTheDocument();
    expect(screen.getByText("0 users")).toBeInTheDocument();
  });

  it("links to the create form", async () => {
    renderPage();
    expect(await screen.findByRole("link", { name: "+ New User" })).toHaveAttribute("href", "/users/new");
  });

  it("shows an inline 403 instead of a table when listing is forbidden", async () => {
    server.use(http.get("*/admin/v1/users", () => HttpResponse.json({ error: { code: "FORBIDDEN", message: "no" } }, { status: 403 })));
    renderPage();
    expect(await screen.findByText(/don't have permission/i)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("links each name to the user's detail page", async () => {
    const u = addUser({ firstName: "Mira", lastName: "Live" });
    renderPage();
    expect(await screen.findByRole("link", { name: "Mira Live" })).toHaveAttribute("href", `/users/${u.id}`);
  });

  it("offers a resend only on needs-attention rows — worded for the state — and it calls the reset endpoint", async () => {
    addUser({ firstName: "Pend", lastName: "Ing", attention: "INVITE_PENDING" });
    addUser({ firstName: "Res", lastName: "Et", attention: "RESET_PENDING" });
    addUser({ firstName: "All", lastName: "Good" });
    renderPage();
    const user = userEvent.setup();

    const pending = (await screen.findByText("Pend Ing")).closest("tr")!;
    const reset = (await screen.findByText("Res Et")).closest("tr")!;
    expect(within(screen.getByText("All Good").closest("tr")!).queryByRole("button")).not.toBeInTheDocument();
    expect(within(reset).getByRole("button", { name: "Resend reset" })).toBeInTheDocument();

    await user.click(within(pending).getByRole("button", { name: "Resend invite" }));
    expect(await within(pending).findByText("Invitation sent")).toBeInTheDocument();
    expect(mockDb.resetCalls).toBe(1);
  });

  it("marks system accounts with a System badge", async () => {
    addUser({ firstName: "Boot", lastName: "Strap", isSystem: true });
    addUser({ firstName: "Plain", lastName: "User" });
    renderPage();

    const system = (await screen.findByText("Boot Strap")).closest("tr")!;
    expect(within(system).getByText("System")).toBeInTheDocument();
    expect(within(screen.getByText("Plain User").closest("tr")!).queryByText("System")).not.toBeInTheDocument();
  });

  describe("attention filter and filters in the address (improve/home-dashboard)", () => {
    it("opens already filtered from the address, as Home links to it", async () => {
      addUser({ firstName: "Exp", lastName: "Ired", attention: "INVITE_EXPIRED" });
      addUser({ firstName: "Pend", lastName: "Ing", attention: "INVITE_PENDING" });
      addUser({ firstName: "All", lastName: "Good" });
      renderAt("/users?attention=INVITE_EXPIRED");

      expect(await screen.findByText("Exp Ired")).toBeInTheDocument();
      expect(screen.queryByText("Pend Ing")).not.toBeInTheDocument();
      expect(screen.queryByText("All Good")).not.toBeInTheDocument();
      expect(screen.getByLabelText("Attention")).toHaveValue("INVITE_EXPIRED");
    });

    it("reads every filter from the address, and ignores values it doesn't know", async () => {
      addUser({ firstName: "Old", lastName: "Timer", status: "INACTIVE", facilityScope: "Kigali" });
      addUser({ firstName: "New", lastName: "Comer", facilityScope: "Kigali" });
      renderAt("/users?status=inactive&facilityScope=Kigali&q=old&attention=BOGUS");

      expect(await screen.findByText("Old Timer")).toBeInTheDocument();
      expect(screen.queryByText("New Comer")).not.toBeInTheDocument();
      expect(screen.getByLabelText("Status")).toHaveValue("INACTIVE");
      expect(screen.getByLabelText("Facility")).toHaveValue("Kigali");
      expect(screen.getByLabelText("Search")).toHaveValue("old");
      expect(screen.getByLabelText("Attention")).toHaveValue("");
    });

    it("Apply writes the filters to the address, Reset clears it, and Back returns to the previous filters", async () => {
      const user = userEvent.setup();
      addUser({ firstName: "Res", lastName: "Et", attention: "RESET_PENDING" });
      addUser({ firstName: "All", lastName: "Good" });
      renderAt("/users");
      await screen.findByText("All Good");

      await user.selectOptions(screen.getByLabelText("Attention"), "Password reset pending");
      await user.click(screen.getByRole("button", { name: "Apply" }));
      await waitFor(() => expect(address()).toBe("/users?attention=RESET_PENDING"));
      await waitFor(() => expect(screen.queryByText("All Good")).not.toBeInTheDocument());
      expect(screen.getByText("Res Et")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Reset" }));
      await waitFor(() => expect(address()).toBe("/users"));
      expect(await screen.findByText("All Good")).toBeInTheDocument();
      expect(screen.getByLabelText("Attention")).toHaveValue("");

      await user.click(screen.getByRole("button", { name: "Back" }));
      await waitFor(() => expect(address()).toBe("/users?attention=RESET_PENDING"));
      await waitFor(() => expect(screen.queryByText("All Good")).not.toBeInTheDocument());
      expect(screen.getByLabelText("Attention")).toHaveValue("RESET_PENDING"); // the form follows the address
    });

    it("sends the attention filter to the server", async () => {
      let seen: string | null = null;
      server.use(
        http.get("*/admin/v1/users", ({ request }) => {
          seen = new URL(request.url).searchParams.get("attention");
          return HttpResponse.json({ data: [], pagination: { page: 0, pageSize: 20, total: 0 } });
        }),
      );
      renderAt("/users?attention=EMAIL_UNVERIFIED");
      await screen.findByText("No users match these filters.");
      expect(seen).toBe("EMAIL_UNVERIFIED");
    });
  });
});
