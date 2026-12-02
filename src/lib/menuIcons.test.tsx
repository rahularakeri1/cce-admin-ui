import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { isKnownIcon, MENU_ICONS, MenuIcon } from "./menuIcons";

// The icons GET /menus gives today (cce-admin-service MenuCatalog).
const IN_USE = [
  // the seven Insights pages (they match cce-insights-ui's own Sidebar.tsx; Patients shares Compliance's icon)…
  "ChartBarIcon",
  "BuildingOffice2Icon",
  "ClipboardDocumentCheckIcon",
  "ExclamationTriangleIcon",
  "SignalIcon",
  "CogIcon",
  // …and the four admin console tabs
  "UsersIcon",
  "ShieldCheckIcon",
  "Bars3Icon",
  "DocumentTextIcon",
];

describe("menu icons", () => {
  it("can draw every icon the pages already use", () => {
    for (const name of IN_USE) expect(isKnownIcon(name), name).toBe(true);
  });

  it("is a curated set, not all 300+", () => {
    const names = Object.keys(MENU_ICONS);
    expect(names.length).toBeGreaterThanOrEqual(60);
    expect(names.length).toBeLessThan(100);
  });

  it("every offered name really draws an icon", () => {
    for (const name of Object.keys(MENU_ICONS)) {
      const { container, unmount } = render(<MenuIcon name={name} />);
      expect(container.querySelector("svg"), name).not.toBeNull();
      unmount();
    }
  });

  it("an icon is decoration: hidden from assistive technology", () => {
    const { container } = render(<MenuIcon name="UsersIcon" />);
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("no name draws a blank of the same size, so labels stay aligned", () => {
    for (const name of [null, undefined, "", "   "]) {
      const { container, unmount } = render(<MenuIcon name={name} className="h-6 w-6" />);
      expect(container.querySelector("svg")).toBeNull();
      expect(container.firstElementChild).toHaveClass("h-6", "w-6");
      unmount();
    }
  });

  it("an unknown name shows a placeholder naming it", () => {
    const { container } = render(<MenuIcon name="NopeIcon" />);
    expect(container.querySelector("svg")).not.toBeNull();
    expect(container.firstElementChild).toHaveAttribute("title", "“NopeIcon” isn't an icon this console can draw");
  });

  it("names are case-sensitive", () => {
    expect(isKnownIcon("chartbaricon")).toBe(false);
    expect(isKnownIcon("ChartBarIcon")).toBe(true);
  });
});
