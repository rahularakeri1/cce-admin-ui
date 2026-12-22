import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { mockDb } from "../mocks/handlers";
import RoleDetailPage from "./RoleDetailPage";
import RoleAccessTab from "./RoleAccessTab";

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
            <Route index element={<RoleAccessTab />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("RoleDetailPage", () => {
  it("has one tab, Access, and shows it", async () => {
    renderAt("/roles/r-2");
    expect(await screen.findByRole("heading", { name: /Facility Administrator/ })).toBeInTheDocument();
    const tabs = screen.getByRole("navigation", { name: "Role sections" });
    expect(tabs.querySelectorAll("a")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Access" })).toHaveAttribute("href", "/roles/r-2");
    expect(await screen.findByLabelText("Dashboard")).toBeInTheDocument();
  });

  it("says when the role does not exist", async () => {
    renderAt("/roles/r-404");
    expect(await screen.findByText("Role not found.")).toBeInTheDocument();
  });
});
