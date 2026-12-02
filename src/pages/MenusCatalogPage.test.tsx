import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { http, HttpResponse } from "msw";
import { mockDb } from "../mocks/handlers";
import { server } from "../mocks/server";
import MenusCatalogPage from "./MenusCatalogPage";

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/menus"]}>
        <MenusCatalogPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const rowOf = (name: RegExp) => screen.getByRole("row", { name });
const labelsIn = (group: string) =>
  within(screen.getByRole("rowgroup", { name: group }))
    .getAllByRole("row")
    .slice(1) // the group's heading row
    .map((row) => within(row).getAllByRole("cell")[1].textContent);

describe("MenusCatalogPage — read-only list of pages", () => {
  it("lists the pages grouped Insights then Admin console, each with position, label, key and path", async () => {
    renderPage();

    const insights = within(await screen.findByRole("rowgroup", { name: "Insights" }));
    const admin = within(screen.getByRole("rowgroup", { name: "Admin console" }));
    expect(insights.getAllByRole("row")).toHaveLength(4); // group heading + 3 pages
    expect(admin.getAllByRole("row")).toHaveLength(5); // group heading + 4 tabs
    const dashboard = within(rowOf(/Dashboard/));
    expect(dashboard.getByText("dashboard")).toBeInTheDocument();
    expect(dashboard.getByText("/")).toBeInTheDocument();
    expect(admin.getByText("admin-protocols")).toBeInTheDocument();
    expect(admin.getByText("/protocols")).toBeInTheDocument();
    const [insightsHeading, adminHeading] = screen.getAllByRole("rowgroup").slice(1); // after the column headings
    expect(insightsHeading).toHaveAccessibleName("Insights");
    expect(adminHeading).toHaveAccessibleName("Admin console");
  });

  it("keeps each console's order, even if the list arrives out of order", async () => {
    server.use(http.get("*/admin/v1/menus", () => HttpResponse.json({ data: [...mockDb.menus].reverse() })));
    renderPage();
    await screen.findByRole("rowgroup", { name: "Insights" });

    expect(labelsIn("Insights")).toEqual(["Dashboard", "Facilities", "Compliance"]);
    expect(labelsIn("Admin console")).toEqual(["Users", "Roles", "Menus", "Protocols"]);
    expect(within(rowOf(/Protocols/)).getAllByRole("cell")[0]).toHaveTextContent("4");
  });

  it("explains in one line that the list is fixed in code and roles get pages on their Menus tab", async () => {
    renderPage();
    await screen.findByRole("rowgroup", { name: "Insights" });

    expect(screen.getByText(/This list is fixed in the consoles' code; which role sees which page is set on each role's Menus tab/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Roles" })).toHaveAttribute("href", "/roles");
  });

  it("offers nothing to edit, arrange, switch off, add or delete", async () => {
    renderPage();
    await screen.findByRole("rowgroup", { name: "Insights" });

    expect(screen.queryAllByRole("button")).toEqual([]);
    expect(screen.queryAllByRole("checkbox")).toEqual([]);
    expect(screen.queryAllByRole("textbox")).toEqual([]);
    expect(screen.queryByRole("link", { name: /Edit|Add/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Active|Inactive/)).not.toBeInTheDocument();
  });

  describe("icons", () => {
    const iconCell = (row: RegExp) => within(rowOf(row)).getAllByRole("cell")[1];

    it("draws each page's icon before its label", async () => {
      renderPage();
      await screen.findByRole("rowgroup", { name: "Insights" });

      for (const row of [/Dashboard/, /Facilities/, /Compliance/, /Users/, /Roles/, /Menus/, /Protocols/]) {
        expect(iconCell(row).querySelector("svg"), String(row)).not.toBeNull();
      }
    });

    it("a page with no icon shows none; a name this console can't draw shows a ? that names it", async () => {
      mockDb.menus[0].icon = null; // Dashboard
      mockDb.menus[2].icon = "FutureIcon"; // Compliance, an icon from a later release
      renderPage();
      await screen.findByRole("rowgroup", { name: "Insights" });

      expect(iconCell(/Dashboard/).querySelector("svg")).toBeNull();
      expect(iconCell(/Compliance/).querySelector("[title]")).toHaveAttribute("title", "“FutureIcon” isn't an icon this console can draw");
    });
  });

  it("says so when the list can't be loaded", async () => {
    mockDb.menuLoadFailNext = { status: 500, code: "INTERNAL", message: "boom" };
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the menu list — try reloading.");
  });

  it("shows a 403 inline", async () => {
    mockDb.menuLoadFailNext = { status: 403, code: "FORBIDDEN", message: "Access denied" };
    renderPage();
    expect(await screen.findByText("You can't view the menu list.")).toBeInTheDocument();
  });
});
