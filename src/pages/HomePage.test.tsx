import { describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { http, HttpResponse } from "msw";
import { server } from "../mocks/server";
import { GATEWAY_403, GATEWAY_DOWN_500, mockDb, type MockProtocol } from "../mocks/handlers";
import { setTokenMenuKeys } from "../test-utils/token";
import HomePage from "./HomePage";

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const card = (name: string) => screen.getByRole("region", { name });
/** The card once loaded: a tile is marked busy and shows a dash while loading, a panel says "Loading…". */
async function findCard(name: string): Promise<HTMLElement> {
  await waitFor(() => {
    const el = screen.getByRole("region", { name });
    expect(el).not.toHaveAttribute("aria-busy", "true");
    expect(within(el).queryByText("Loading…")).not.toBeInTheDocument();
  });
  return card(name);
}
const link = (scope: HTMLElement, name: string | RegExp) => within(scope).getByRole("link", { name });

function protocol(n: number, url: string, version: string, status: "ACTIVE" | "RETIRED"): MockProtocol {
  return {
    id: `p-${n}`,
    url,
    version,
    canonical: `${url}|${version}`,
    status,
    loadedAt: new Date(2026, 10, 1, 0, n).toISOString(),
    definition: { resourceType: "PlanDefinition", url, version },
  };
}

describe("HomePage — a Super Admin (every tab)", () => {
  it("counts users, with each number linking to the Users list already filtered", async () => {
    renderPage();
    const people = await findCard("Users");
    expect(link(people, "42 total")).toHaveTextContent("42"); // the big number is the link
    expect(link(people, "42 total")).toHaveAttribute("href", "/users");
    expect(link(people, "38 active")).toHaveAttribute("href", "/users?status=ACTIVE");
    expect(link(people, "4 inactive")).toHaveAttribute("href", "/users?status=INACTIVE");
    // one line per attention state that is not zero, with the Users list's labels
    expect(link(people, "1 invitation pending")).toHaveAttribute("href", "/users?attention=INVITE_PENDING");
    expect(link(people, "2 invite expired")).toHaveAttribute("href", "/users?attention=INVITE_EXPIRED");
    expect(link(people, "1 email not verified")).toHaveAttribute("href", "/users?attention=EMAIL_UNVERIFIED");
    expect(within(people).queryByText(/reset pending/i)).not.toBeInTheDocument();
  });

  it("says when the counts are capped at Keycloak's read limit", async () => {
    mockDb.dashboardVariant = "capped";
    renderPage();
    const people = await findCard("Users");
    expect(link(people, "1000+ total")).toHaveTextContent("1000+");
    expect(within(people).getByText(/first 1000 users Keycloak returned/)).toBeInTheDocument();
  });

  it("lists roles nobody holds, and warns about roles that can't open the console, linking to their Permissions tab", async () => {
    renderPage();
    const roles = await findCard("Roles");
    expect(link(roles, "6 console roles")).toHaveAttribute("href", "/roles");
    expect(link(roles, "L2_SUPPORT")).toHaveAttribute("href", "/roles/r-l2");
    expect(within(roles).getByText("Can't open the console")).toBeInTheDocument();
    expect(link(roles, "DATA_OPS")).toHaveAttribute("href", "/roles/r-dataops/permissions");
    expect(within(roles).getByText("GET /admin/v1/me")).toBeInTheDocument();
  });

  it("builds every note under a tile the same way — title, items, hint — with the warning above the 'No members' note", async () => {
    renderPage();
    const roles = await findCard("Roles");
    const warning = within(roles).getByText("Can't open the console");
    const note = within(roles).getByText("No members");
    expect(warning.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); // warning first
    for (const title of [warning, note]) {
      const box = title.parentElement!; // the box: its bold title, a list of links, a small hint
      expect(title).toHaveClass("font-semibold");
      expect(box.querySelector("ul")).not.toBeNull();
      expect(box.querySelector("p.text-xs")).not.toBeNull();
    }
    // the same anatomy in the Users tile
    const users = await findCard("Users");
    const attention = within(users).getByText("Needs attention");
    expect(attention).toHaveClass("font-semibold");
    expect(attention.parentElement!.querySelector("ul")).not.toBeNull();
    expect(within(users).getByText("Select a line to see those users.")).toBeInTheDocument();
  });

  it("shows no console-access warning when every role with an admin tab has its rule", async () => {
    mockDb.dashboard.roles.missingConsoleRule = [];
    renderPage();
    const roles = await findCard("Roles");
    expect(within(roles).queryByText("Can't open the console")).not.toBeInTheDocument();
  });

  it("lists the recent changes in plain words: the action, the user or role, who changed it, and the date and time", async () => {
    mockDb.dashboard.activity.recent = [
      { id: "a-1", createdAt: new Date().toISOString(), actorUsername: "testadmin", action: "USER_ROLES_UPDATED", entityType: "USER", entityId: "u-mira", entityLabel: "mira.live" },
      { id: "a-2", createdAt: "2026-12-03T10:00:00Z", actorUsername: null, action: "ROLE_CREATED", entityType: "ROLE", entityId: "r-dataops", entityLabel: "DATA_OPS" },
      { id: "a-3", createdAt: "2026-12-02T10:00:00Z", actorUsername: "testadmin", action: "ROLE_DELETED", entityType: "ROLE", entityId: "0f8e7d6c-1234-5678-9abc-def012345678", entityLabel: null },
      { id: "a-4", createdAt: "2026-12-01T10:00:00Z", actorUsername: "testadmin", action: "SOMETHING_NEW", entityType: "OTHER", entityId: "x-1", entityLabel: "thing" },
    ];
    renderPage();
    const recent = await findCard("Recent changes");
    const table = within(recent).getByRole("table", { name: "Recent changes" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Action",
      "Applies to",
      "Changed by",
      "Date & time",
    ]);
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(4);

    // a user: the action in words, a link, who did it, and when
    expect(within(rows[0]).getByText("Changed user's roles")).toBeInTheDocument();
    expect(link(rows[0], "mira.live")).toHaveAttribute("href", "/users/u-mira");
    expect(within(rows[0]).getByText("testadmin")).toBeInTheDocument();
    expect(within(rows[0]).getByText(/less than a minute ago/)).toBeInTheDocument();

    // the date is written out in full, with how long ago under it; no actor reads as the system
    expect(within(rows[1]).getByText(/^\d{2} \w{3} 2026, \d{2}:\d{2}$/)).toBeInTheDocument();
    expect(within(rows[1]).getByText(/ago$/)).toBeInTheDocument();
    expect(within(rows[1]).getByText("System (script)")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Created role")).toBeInTheDocument();
    expect(link(rows[1], "DATA_OPS")).toHaveAttribute("href", "/roles/r-dataops");

    expect(link(rows[2], "0f8e7d6c")).toHaveAttribute("href", "/roles/0f8e7d6c-1234-5678-9abc-def012345678"); // short id, no label
    expect(within(rows[3]).getByText("Something new")).toBeInTheDocument(); // an action this build doesn't know
    expect(within(rows[3]).getByText("thing")).toBeInTheDocument();
    expect(within(rows[3]).queryByRole("link")).not.toBeInTheDocument(); // neither a user nor a role: no link
  });

  it("warns about failed changes and lists them in a table on Show: open the user, or create them again", async () => {
    const user = userEvent.setup();
    mockDb.dashboard.activity.failed = [
      { id: "f-2", createdAt: "2026-12-04T09:58:00Z", actorUsername: "testadmin", action: "USER_SYNC_FAILED", entityId: "kc-mira", username: "mira.live", operation: "role change", reason: "timeout", personExists: true },
      { id: "f-1", createdAt: "2026-12-03T14:10:05Z", actorUsername: null, action: "USER_PROVISIONING_FAILED", entityId: "kc-gone", username: "john.k", operation: "creation", reason: "Keycloak could not assign the roles", personExists: false },
    ];
    mockDb.dashboard.activity.failedLast30Days = 3;
    renderPage();
    const recent = await findCard("Recent changes");
    expect(within(recent).getByText("3 failed changes in the last 30 days")).toBeInTheDocument();
    expect(within(recent).queryByRole("table", { name: "Failed changes" })).not.toBeInTheDocument();

    await user.click(within(recent).getByRole("button", { name: "Show" }));
    const table = within(recent).getByRole("table", { name: "Failed changes" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "What failed",
      "User",
      "Changed by",
      "Date & time",
      "Next step",
    ]);
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);

    expect(within(rows[0]).getByText("Role change failed")).toBeInTheDocument();
    expect(within(rows[0]).getByText("timeout")).toBeInTheDocument(); // the reason is shown, not hidden in a tooltip
    expect(within(rows[0]).getByText("mira.live")).toBeInTheDocument();
    expect(within(rows[0]).getByText("testadmin")).toBeInTheDocument();
    expect(link(rows[0], "Open user")).toHaveAttribute("href", "/users/kc-mira");

    expect(within(rows[1]).getByText("User creation failed")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Keycloak could not assign the roles")).toBeInTheDocument();
    expect(within(rows[1]).getByText("System (script)")).toBeInTheDocument();
    expect(within(rows[1]).getByText(/Account removed/)).toBeInTheDocument();
    expect(link(rows[1], "Create again")).toHaveAttribute("href", "/users/new");
    expect(within(recent).getByText("Showing 2 of 3.")).toBeInTheDocument();

    await user.click(within(recent).getByRole("button", { name: "Hide" }));
    expect(within(recent).queryByRole("table", { name: "Failed changes" })).not.toBeInTheDocument();
  });

  it("has no failed-changes warning when nothing failed", async () => {
    mockDb.dashboard.activity.failed = [];
    mockDb.dashboard.activity.failedLast30Days = 0;
    renderPage();
    const recent = await findCard("Recent changes");
    expect(within(recent).getByText("Changed user's roles")).toBeInTheDocument();
    expect(within(recent).queryByText(/failed change/)).not.toBeInTheDocument();
  });

  it("shows the protocol total with both counts, active and retired, linking to the Protocols tab", async () => {
    mockDb.protocols.push(protocol(20, "http://openphc.org/PlanDefinition/pnc", "1.0.0", "ACTIVE"));
    mockDb.protocols.push(protocol(21, "http://openphc.org/PlanDefinition/old", "1.0.0", "RETIRED"));
    mockDb.protocols.push(protocol(22, "http://openphc.org/PlanDefinition/older", "1.0.0", "RETIRED"));
    renderPage();
    const protocols = await findCard("Protocols");
    expect(link(protocols, "5 total")).toHaveTextContent("5"); // 2 seeded + 3 added
    expect(link(protocols, "5 total")).toHaveAttribute("href", "/protocols");
    expect(link(protocols, "2 active")).toHaveAttribute("href", "/protocols");
    expect(link(protocols, "3 retired")).toHaveAttribute("href", "/protocols");
  });

  it("warns about a protocol with more than one ACTIVE version, linking to each version", async () => {
    mockDb.protocols.push(protocol(10, "http://openphc.org/PlanDefinition/anc", "1.10.0", "ACTIVE"));
    mockDb.protocols.push(protocol(11, "http://openphc.org/PlanDefinition/anc", "1.2.0", "ACTIVE"));
    renderPage();
    const protocols = await findCard("Protocols");
    expect(within(protocols).getByText("2 active versions of one protocol")).toBeInTheDocument();
    expect(within(protocols).getByText("http://openphc.org/PlanDefinition/anc")).toBeInTheDocument();
    const versions = within(protocols).getAllByRole("link").slice(3); // the first three links are the total, active and retired
    expect(versions.map((a) => a.textContent)).toEqual(["1.2.0", "1.10.0"]); // in version order
    expect(versions[0]).toHaveAttribute("href", "/protocols/p-11");
  });

  it("says the counts cover the newest 200 when there are more protocols", async () => {
    for (let i = 0; i < 199; i++) mockDb.protocols.push(protocol(100 + i, `http://x/PlanDefinition/p${i}`, "1.0.0", "RETIRED"));
    renderPage();
    const protocols = await findCard("Protocols");
    expect(within(protocols).getByText("Counts cover the newest 200 of 201 protocols.")).toBeInTheDocument();
  });

  it("shows a protocol-service outage in the Protocols card only, with Retry", async () => {
    const user = userEvent.setup();
    mockDb.protocolFailNext = GATEWAY_DOWN_500;
    renderPage();
    const protocols = await findCard("Protocols");
    expect(within(protocols).getByText(/Protocol service unavailable/)).toBeInTheDocument();
    expect(link(await findCard("Users"), "42 total")).toBeInTheDocument(); // the other cards still show

    await user.click(within(protocols).getByRole("button", { name: "Retry" }));
    expect(await within(card("Protocols")).findByRole("link", { name: "1 active" })).toBeInTheDocument();
  });

  it("says when the role may not read protocols (gateway 403)", async () => {
    mockDb.protocolFailNext = GATEWAY_403;
    renderPage();
    const protocols = await findCard("Protocols");
    expect(within(protocols).getByText("Your role isn't allowed to do this.")).toBeInTheDocument();
    expect(within(protocols).queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("shows the parts it has when the database can't be read", async () => {
    mockDb.dashboardVariant = "partial";
    renderPage();
    expect(link(await findCard("Users"), "42 total")).toBeInTheDocument();
    expect(within(card("Roles")).getByText(/console-access check couldn't be run/)).toBeInTheDocument();
    expect(within(card("Roles")).getByRole("link", { name: "L2_SUPPORT" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "System checks" })).not.toBeInTheDocument(); // the row is gone
    expect(within(card("Recent changes")).getByText(/Recent changes couldn't be loaded/)).toBeInTheDocument();
  });

  it("says Keycloak can't be reached on a 502, and still loads the Protocols card", async () => {
    mockDb.dashboardVariant = "keycloakDown";
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Keycloak can't be reached — users and roles can't be shown right now.");
    expect(await within(card("Protocols")).findByRole("link", { name: "1 active" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Users" })).not.toBeInTheDocument();
  });

  it("shows a 403 inline", async () => {
    server.use(
      http.get("*/admin/v1/dashboard", () =>
        HttpResponse.json({ error: { code: "FORBIDDEN", message: "Access denied" } }, { status: 403 }),
      ),
    );
    renderPage();
    expect(await screen.findByText("You don't have permission to do this.")).toBeInTheDocument();
  });

  it("offers Retry for any other failure", async () => {
    const user = userEvent.setup();
    let calls = 0;
    server.use(
      http.get("*/admin/v1/dashboard", () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ error: { code: "INTERNAL", message: "boom" } }, { status: 500 })
          : HttpResponse.json({ data: mockDb.dashboard });
      }),
    );
    renderPage();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't load the summary.");
    await user.click(within(alert).getByRole("button", { name: "Retry" }));
    expect(link(await findCard("Users"), "42 total")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows when the summary was made, and Refresh reloads the summary and the protocols", async () => {
    const user = userEvent.setup();
    renderPage();
    await findCard("Users");
    await findCard("Protocols");
    expect(screen.getByText(/^updated \d{2}:\d{2}$/)).toBeInTheDocument();
    expect(mockDb.dashboardCalls).toBe(1);
    expect(mockDb.protocolListCalls).toBe(1);

    mockDb.dashboard.people.total = 43;
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await within(card("Users")).findByRole("link", { name: "43 total" })).toBeInTheDocument();
    await waitFor(() => expect(mockDb.protocolListCalls).toBe(2));
    expect(mockDb.dashboardCalls).toBe(2);
  });
});

describe("HomePage — layout (follows the Insights dashboard)", () => {
  it("has a page description and the Overview and Activity sections (no system-checks row)", async () => {
    renderPage();
    expect(screen.getByRole("heading", { name: "Home" })).toBeInTheDocument();
    expect(screen.getByText(/what needs attention, and what changed recently/)).toBeInTheDocument();
    await findCard("Recent changes");
    for (const label of ["Overview", "Activity"]) expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.queryByText("System")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "System checks" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Brute-force|Email server|Email not set/)).not.toBeInTheDocument();
  });

  it("shows each tile as a dash, marked busy, until its data arrives — then the big number", async () => {
    renderPage();
    const people = screen.getByRole("region", { name: "Users" });
    expect(people).toHaveAttribute("aria-busy", "true");
    expect(people).toHaveTextContent("—");
    expect(screen.getByRole("region", { name: "Protocols" })).toHaveAttribute("aria-busy", "true");

    const loaded = await findCard("Users");
    expect(loaded).toHaveAttribute("aria-busy", "false");
    expect(loaded).not.toHaveTextContent("—");
    expect(loaded).toHaveTextContent("42");
  });

  it("explains how a figure is worked out in an ⓘ tooltip on each tile", async () => {
    const user = userEvent.setup();
    renderPage();
    const roles = await findCard("Roles");
    await user.hover(within(roles).getByRole("button", { name: "About Roles" }));
    expect(within(roles).getByRole("tooltip")).toHaveTextContent(/no gateway permission for GET \/admin\/v1\/me/);
  });

  it("puts each ⓘ right beside the title it explains, not in the card's corner", async () => {
    renderPage();
    for (const name of ["Users", "Roles", "Protocols", "Recent changes"]) {
      const region = await findCard(name);
      const title = within(region).getByRole("heading", { name });
      const tip = within(region).queryByRole("button", { name: `About ${name}` });
      if (name === "Recent changes") {
        expect(tip, name).not.toBeInTheDocument(); // nothing to explain there
      } else {
        expect(title.parentElement, name).toContainElement(tip); // the same row as the title
      }
    }
  });

  it("opens the last tile's tooltip leftwards so it doesn't run past the page edge, and the others rightwards", async () => {
    const user = userEvent.setup();
    renderPage();
    await findCard("Protocols");
    await user.hover(within(card("Users")).getByRole("button", { name: "About Users" }));
    expect(within(card("Users")).getByRole("tooltip")).toHaveClass("left-0");
    await user.hover(within(card("Protocols")).getByRole("button", { name: "About Protocols" }));
    expect(within(card("Protocols")).getByRole("tooltip")).toHaveClass("right-0");
  });

  it("keeps a lone tile's tooltip opening rightwards (a protocol manager has only the Protocols tile)", async () => {
    setTokenMenuKeys(["admin-protocols"]);
    const user = userEvent.setup();
    renderPage();
    await findCard("Protocols");
    await user.hover(within(card("Protocols")).getByRole("button", { name: "About Protocols" }));
    expect(within(card("Protocols")).getByRole("tooltip")).toHaveClass("left-0");
  });

  it("shows only the Overview section to a protocol manager", async () => {
    setTokenMenuKeys(["admin-protocols"]);
    renderPage();
    await findCard("Protocols");
    expect(screen.getByText("Overview")).toBeInTheDocument();
    expect(screen.queryByText("Activity")).not.toBeInTheDocument();
  });
});

describe("HomePage — cards follow the person's tabs", () => {
  it("a protocol manager sees only the Protocols card, and the summary is never asked for", async () => {
    setTokenMenuKeys(["admin-protocols"]);
    renderPage();
    expect(link(await findCard("Protocols"), "1 active")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Users" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Recent changes" })).not.toBeInTheDocument();
    expect(mockDb.dashboardCalls).toBe(0);
  });

  it("without the Protocols tab there is no Protocols card and no protocol call", async () => {
    setTokenMenuKeys(["admin-users", "admin-roles"]);
    renderPage();
    await findCard("Users");
    expect(screen.queryByRole("region", { name: "Protocols" })).not.toBeInTheDocument();
    expect(mockDb.protocolListCalls).toBe(0);
  });
});
