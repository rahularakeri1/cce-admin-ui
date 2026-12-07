import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRolePermissions, replaceRolePermissions, type Permission } from "../api/roles";

const key = (roleId: string) => ["roles", roleId, "permissions"] as const;

export function useRolePermissions(roleId: string) {
  return useQuery({ queryKey: key(roleId), queryFn: () => getRolePermissions(roleId) });
}

// On success the server's own response replaces the cached rows, so the tab shows what was stored.
export function useSaveRolePermissions(roleId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rows: Permission[]) => replaceRolePermissions(roleId, rows),
    onSuccess: (result) => {
      queryClient.setQueryData(key(roleId), result.permissions);
    },
  });
}
