import { useQuery } from "@tanstack/react-query";
import { listMenus } from "../api/menus";

/**
 * The fixed list of pages a role can be given (GET /menus), read-only. Shared by the Roles list (labels for each role's
 * menus) and the role's Menus tab (same list, same cache key).
 */
export function useMenuCatalog() {
  return useQuery({ queryKey: ["menus"], queryFn: listMenus });
}
