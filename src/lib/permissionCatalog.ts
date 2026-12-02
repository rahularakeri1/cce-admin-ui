import type { CatalogEntry, CatalogRow } from "../api/permissionCatalog";

/** The row shape the Permissions tab edits (the tab adds its own `key` for React). */
export interface EditableRow {
  httpMethod: string;
  uriPattern: string;
  description: string;
  category: string;
}

/**
 * Rows are told apart by method + pattern only, never by their text: the same row suggested by two screens is one row, and an
 * admin editing a row's description does not make it a different row.
 */
export const rowId = (r: { httpMethod: string; uriPattern: string }) => `${r.httpMethod} ${r.uriPattern.trim()}`;

const ids = (rows: { httpMethod: string; uriPattern: string }[]) => new Set(rows.map(rowId));

/** A screen is ticked when ALL its rows are present. */
export function isTicked(entry: CatalogEntry, rows: { httpMethod: string; uriPattern: string }[]): boolean {
  const present = ids(rows);
  return entry.rows.length > 0 && entry.rows.every((r) => present.has(rowId(r)));
}

/** How many of the screen's rows are present: lets the panel show a half-added screen as such. */
export function presentCount(entry: CatalogEntry, rows: { httpMethod: string; uriPattern: string }[]): number {
  const present = ids(rows);
  return entry.rows.filter((r) => present.has(rowId(r))).length;
}

export function tickedEntries(entries: CatalogEntry[], rows: { httpMethod: string; uriPattern: string }[]): CatalogEntry[] {
  return entries.filter((e) => isTicked(e, rows));
}

/** The other ticked screens that already provide ALL of this screen's rows (so it cannot be unticked on its own). */
export function includedIn(entry: CatalogEntry, entries: CatalogEntry[], rows: { httpMethod: string; uriPattern: string }[]): CatalogEntry[] {
  const mine = ids(entry.rows);
  const others = tickedEntries(entries, rows).filter((o) => o.key !== entry.key);
  const covered = new Set(others.flatMap((o) => o.rows.map(rowId)));
  return [...mine].every((id) => covered.has(id)) ? others.filter((o) => o.rows.some((r) => mine.has(rowId(r)))) : [];
}

/** Adds the screen's rows that are not there yet, at the end; rows already present are left exactly as they are. */
export function addEntry<T extends EditableRow>(rows: T[], entry: CatalogEntry, make: (row: CatalogRow) => T): T[] {
  const present = ids(rows);
  return [...rows, ...entry.rows.filter((r) => !present.has(rowId(r))).map(make)];
}

/** Removes the screen's rows, except those another ticked screen still needs. */
export function removeEntry<T extends EditableRow>(rows: T[], entry: CatalogEntry, entries: CatalogEntry[]): T[] {
  const needed = new Set(
    tickedEntries(entries, rows)
      .filter((o) => o.key !== entry.key)
      .flatMap((o) => o.rows.map(rowId)),
  );
  const mine = ids(entry.rows);
  return rows.filter((r) => !mine.has(rowId(r)) || needed.has(rowId(r)));
}

/** A row that no screen of the list contains: typed by hand (or from before the list), shown as "custom". */
export function isCustomRow(row: { httpMethod: string; uriPattern: string }, entries: CatalogEntry[]): boolean {
  const id = rowId(row);
  return !entries.some((e) => e.rows.some((r) => rowId(r) === id));
}
