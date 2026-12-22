import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRoleAccess, replaceRoleAccess, type SaveAccessInput } from "../api/roles";
import { rolesKey } from "./useRoles";

const accessKey = (roleId: string) => ["roles", roleId, "access"] as const;

/** The screens a role holds (GET /roles/:id/access). */
export function useRoleAccess(roleId: string) {
  return useQuery({ queryKey: accessKey(roleId), queryFn: () => getRoleAccess(roleId) });
}

/** Saves the COMPLETE set of screens (PUT /roles/:id/access). The server's answer becomes the cached state. */
export function useSaveRoleAccess(roleId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveAccessInput) => replaceRoleAccess(roleId, input),
    onSuccess: (access) => {
      queryClient.setQueryData(accessKey(roleId), access);
      // The list shows each role's menus and its out-of-step badge; the role's own record carries them too.
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: rolesKey, exact: true }),
        queryClient.invalidateQueries({ queryKey: [...rolesKey, roleId], exact: true }),
      ]);
    },
  });
}
