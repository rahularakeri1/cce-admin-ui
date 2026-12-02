import { describe, expect, it } from "vitest";
import type { CatalogEntry } from "../api/permissionCatalog";
import { addEntry, includedIn, isCustomRow, isTicked, presentCount, removeEntry, rowId, type EditableRow } from "./permissionCatalog";

const r = (area: string, text = area) => ({ httpMethod: "GET", uriPattern: `/v1/insights/${area}/**`, description: text, category: "Insights" });
const entry = (key: string, areas: string[]): CatalogEntry => ({
  key,
  group: "INSIGHTS",
  label: key.toUpperCase(),
  description: key,
  menuKey: key,
  rows: areas.map((a) => r(a)),
});
const row = (area: string, description = ""): EditableRow => ({ httpMethod: "GET", uriPattern: `/v1/insights/${area}/**`, description, category: "" });

const dashboard = entry("dashboard", ["dashboard", "deviations", "facilities"]);
const facilities = entry("facilities", ["dashboard", "facilities"]);
const events = entry("events", ["events", "lookups"]);
const all = [dashboard, facilities, events];

describe("permission suggestion helpers", () => {
  it("tells rows apart by method and pattern only, not by text or stray spaces", () => {
    expect(rowId({ httpMethod: "GET", uriPattern: " /a/** " })).toBe(rowId({ httpMethod: "GET", uriPattern: "/a/**" }));
    expect(rowId({ httpMethod: "GET", uriPattern: "/a/**" })).not.toBe(rowId({ httpMethod: "POST", uriPattern: "/a/**" }));
  });

  it("a screen is ticked only when all its rows are present; a half-added one is counted", () => {
    expect(isTicked(events, [row("events"), row("lookups")])).toBe(true);
    expect(isTicked(events, [row("events")])).toBe(false);
    expect(presentCount(events, [row("events")])).toBe(1);
    expect(isTicked({ ...events, rows: [] }, [])).toBe(false); // an empty entry is never ticked
  });

  it("adds only the missing rows and leaves existing rows (and their edited text) alone", () => {
    const rows = [row("events", "my own wording")];
    const next = addEntry(rows, events, (c) => ({ httpMethod: c.httpMethod, uriPattern: c.uriPattern, description: c.description ?? "", category: c.category ?? "" }));

    expect(next).toHaveLength(2);
    expect(next[0].description).toBe("my own wording");
    expect(next[1].uriPattern).toBe("/v1/insights/lookups/**");
    expect(next[1].description).toBe("lookups");
  });

  it("removing a screen keeps rows another ticked screen still needs, and rows it never owned", () => {
    const rows = [row("dashboard"), row("deviations"), row("facilities"), row("custom-thing")];
    // dashboard and facilities are both ticked; removing dashboard drops only what facilities does not need
    const next = removeEntry(rows, dashboard, all);

    expect(next.map((x) => x.uriPattern)).toEqual(["/v1/insights/dashboard/**", "/v1/insights/facilities/**", "/v1/insights/custom-thing/**"]);
  });

  it("a screen whose rows are all provided by another ticked screen is 'included in' it, and cannot be unticked alone", () => {
    const rows = [row("dashboard"), row("deviations"), row("facilities")];

    expect(includedIn(facilities, all, rows).map((e) => e.key)).toEqual(["dashboard"]);
    expect(includedIn(dashboard, all, rows)).toEqual([]); // dashboard has rows facilities lacks
    expect(includedIn(events, all, rows)).toEqual([]);
  });

  it("custom rows are those no screen of the list contains", () => {
    expect(isCustomRow(row("dashboard"), all)).toBe(false);
    expect(isCustomRow(row("something-else"), all)).toBe(true);
    expect(isCustomRow({ httpMethod: "POST", uriPattern: "/v1/insights/dashboard/**" }, all)).toBe(true); // same pattern, other method
  });
});
