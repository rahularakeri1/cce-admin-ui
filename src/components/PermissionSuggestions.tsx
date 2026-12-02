import { useEffect, useRef } from "react";
import type { CatalogEntry } from "../api/permissionCatalog";
import { includedIn, isTicked, presentCount, type EditableRow } from "../lib/permissionCatalog";

const GROUPS: { group: string; title: string }[] = [
  { group: "INSIGHTS", title: "Insights pages" },
  { group: "ADMIN", title: "Admin console" },
];

function EntryTick({
  entry,
  entries,
  rows,
  onToggle,
}: {
  entry: CatalogEntry;
  entries: CatalogEntry[];
  rows: EditableRow[];
  onToggle: (entry: CatalogEntry, ticked: boolean) => void;
}) {
  const ticked = isTicked(entry, rows);
  const have = presentCount(entry, rows);
  const partial = !ticked && have > 0;
  const covering = ticked ? includedIn(entry, entries, rows) : [];
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.indeterminate = partial;
  }, [partial]);

  return (
    <li className="rounded-md border border-gray-200 bg-white px-3 py-2">
      <label className="flex items-start gap-2 text-sm">
        <input
          ref={box}
          type="checkbox"
          checked={ticked}
          disabled={covering.length > 0}
          onChange={() => onToggle(entry, ticked)}
          aria-label={`Suggested: ${entry.label}`}
          className="mt-0.5"
        />
        <span>
          <span className="font-medium text-gray-900">{entry.label}</span>
          <span className="ml-2 text-gray-500">{entry.description}</span>
          {partial && (
            <span className="ml-2 text-xs text-amber-700">
              Partly added ({have} of {entry.rows.length} rows)
            </span>
          )}
          {covering.length > 0 && (
            <span className="ml-2 text-xs text-gray-500">Included in {covering.map((c) => c.label).join(", ")}</span>
          )}
        </span>
      </label>
      <details className="ml-6 mt-1 text-xs text-gray-600">
        <summary className="cursor-pointer select-none">
          {entry.rows.length} {entry.rows.length === 1 ? "row" : "rows"}
        </summary>
        <ul className="mt-1 space-y-0.5 font-mono">
          {entry.rows.map((r) => (
            <li key={`${r.httpMethod} ${r.uriPattern}`}>
              {r.httpMethod} {r.uriPattern}
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}

/**
 * The suggestion list on the Permissions tab: one tick per screen. Ticking only adds that screen's rows to the table below and
 * unticking removes them; nothing is saved until Save. It suggests, it never derives — menus and permissions stay independent.
 */
export function PermissionSuggestions({
  entries,
  rows,
  onToggle,
}: {
  entries: CatalogEntry[];
  rows: EditableRow[];
  onToggle: (entry: CatalogEntry, ticked: boolean) => void;
}) {
  return (
    <section aria-labelledby="suggested-heading" className="mb-4 rounded-md border border-gray-200 bg-gray-50 p-3">
      <h3 id="suggested-heading" className="text-sm font-semibold text-gray-900">
        Suggested permissions
      </h3>
      <p className="mb-2 text-xs text-gray-600">
        Tick a screen to add the API rules it needs, then press Save. Nothing changes until you save, and you can still add, edit or
        remove rows by hand below. Ticking a menu does not tick a permission, and the gateway applies saved changes when it restarts.
      </p>
      {GROUPS.map(({ group, title }) => {
        const inGroup = entries.filter((e) => e.group === group);
        if (inGroup.length === 0) return null;
        return (
          <div key={group} className="mt-2">
            <h4 className="mb-1 text-xs font-medium uppercase text-gray-500">{title}</h4>
            <ul className="grid gap-2 sm:grid-cols-2">
              {inGroup.map((e) => (
                <EntryTick key={e.key} entry={e} entries={entries} rows={rows} onToggle={onToggle} />
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
