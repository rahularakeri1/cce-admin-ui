import { request } from "./client";

/** One suggested permission row, in the shape a role's permissions are saved in. */
export interface CatalogRow {
  httpMethod: string;
  uriPattern: string;
  description: string | null;
  category: string | null;
}

/** One screen of the suggestion list: its rows, and the menu key it belongs to (null for a page without a menu). */
export interface CatalogEntry {
  key: string;
  group: string;
  label: string;
  description: string;
  menuKey: string | null;
  rows: CatalogRow[];
}

/** GET /permission-catalog: the fixed, per-screen suggestion list kept in cce-admin-service (read-only, SUPER_ADMIN only). */
export async function getPermissionCatalog(): Promise<CatalogEntry[]> {
  return (await request<CatalogEntry[]>("/permission-catalog")).data;
}
