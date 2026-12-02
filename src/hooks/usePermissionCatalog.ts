import { useQuery } from "@tanstack/react-query";
import { getPermissionCatalog } from "../api/permissionCatalog";

/** The suggestion list. It changes only with a service release, so it is fetched once per session. */
export function usePermissionCatalog() {
  return useQuery({
    queryKey: ["permission-catalog"],
    queryFn: getPermissionCatalog,
    staleTime: Infinity,
    retry: false, // the tab works without it (rows can be typed by hand), so a failure is shown, not retried
  });
}
