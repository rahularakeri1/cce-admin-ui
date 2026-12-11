import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRoleMenuKeys, replaceRoleMenus } from "../api/roles";
import { rolesKey } from "./useRoles";

/** The menu keys a role holds (GET /roles/:id/menus). */
export function useRoleMenuKeys(roleId: string) {
  return useQuery({ queryKey: ["roles", roleId, "menus"], queryFn: () => getRoleMenuKeys(roleId) });
}

/** Saves the role's COMPLETE set of menu keys (PUT /roles/:id/menus with { menuKeys }). */
export function useSaveRoleMenus(roleId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (menuKeys: string[]) => replaceRoleMenus(roleId, menuKeys),
    // The server's own response becomes the new "last fetched" state — not a client guess.
    onSuccess: (menuKeys) => {
      queryClient.setQueryData(["roles", roleId, "menus"], menuKeys);
      // The roles list carries each role's menus, so it is stale now (the list and this role's own record).
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: rolesKey, exact: true }),
        queryClient.invalidateQueries({ queryKey: [...rolesKey, roleId], exact: true }),
      ]);
    },
  });
}
