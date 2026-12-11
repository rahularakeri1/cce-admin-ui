import { request } from "./client";

export interface Role {
  id: string;
  name: string;
  displayName: string;
  description: string | null;
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
  /** The menus the role holds, in catalog order. Only GET /roles and GET /roles/:id return it; create and update leave it out. */
  menuKeys?: string[];
}

export interface CreateRoleInput {
  name: string;
  displayName: string;
  description?: string;
}

export async function listRoles(): Promise<Role[]> {
  return (await request<Role[]>("/roles")).data;
}

export async function getRole(id: string): Promise<Role> {
  return (await request<Role>(`/roles/${id}`)).data;
}

export async function createRole(input: CreateRoleInput): Promise<Role> {
  return (await request<Role>("/roles", { method: "POST", body: JSON.stringify(input) })).data;
}

export async function deleteRole(id: string): Promise<void> {
  await request<void>(`/roles/${id}`, { method: "DELETE" });
}

/** The menu keys the role holds (in Keycloak, as menu roles inside the role), in catalog order. */
export async function getRoleMenuKeys(id: string): Promise<string[]> {
  return (await request<{ menuKeys: string[] }>(`/roles/${id}/menus`)).data.menuKeys;
}

/** Full-replacement: always the complete desired set of menu keys, never a diff. */
export async function replaceRoleMenus(id: string, menuKeys: string[]): Promise<string[]> {
  const res = await request<{ menuKeys: string[] }>(`/roles/${id}/menus`, {
    method: "PUT",
    body: JSON.stringify({ menuKeys }),
  });
  return res.data.menuKeys;
}

export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

export interface Permission {
  id?: number;
  httpMethod: HttpMethod;
  uriPattern: string;
  description: string | null;
  category: string | null;
}

export interface PermissionsResult {
  permissions: Permission[];
}

export async function getRolePermissions(id: string): Promise<Permission[]> {
  return (await request<PermissionsResult>(`/roles/${id}/permissions`)).data.permissions;
}

/** Saves the complete set and returns it as stored. */
export async function replaceRolePermissions(id: string, permissions: Permission[]): Promise<PermissionsResult> {
  const body = permissions.map(({ httpMethod, uriPattern, description, category }) => ({
    httpMethod,
    uriPattern,
    description: description || null,
    category: category || null,
  }));
  return (
    await request<PermissionsResult>(`/roles/${id}/permissions`, {
      method: "PUT",
      body: JSON.stringify({ permissions: body }),
    })
  ).data;
}

