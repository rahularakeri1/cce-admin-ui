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
  /** True when the role's gateway rows do not match its screens. GET /roles and GET /roles/:id only. */
  outOfStep?: boolean;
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

export interface OtherRule {
  httpMethod: string;
  uriPattern: string;
  description: string | null;
  category: string | null;
}

export interface RoleAccess {
  /** Screens and actions the role holds, as keys (see lib/screenCatalog.ts). */
  screenKeys: string[];
  /** The role's gateway rules that no screen generated. */
  otherRules: OtherRule[];
  /** Ticked screens whose gateway rows are not all there ("Partly allowed"). */
  incomplete: string[];
  outOfStep: boolean;
}

export interface SaveAccessInput {
  /** Always the COMPLETE set, never a diff. */
  screenKeys: string[];
  removeRules?: { httpMethod: string; uriPattern: string }[];
}

export async function getRoleAccess(id: string): Promise<RoleAccess> {
  return (await request<RoleAccess>(`/roles/${id}/access`)).data;
}

export async function replaceRoleAccess(id: string, input: SaveAccessInput): Promise<RoleAccess> {
  return (await request<RoleAccess>(`/roles/${id}/access`, { method: "PUT", body: JSON.stringify(input) })).data;
}
