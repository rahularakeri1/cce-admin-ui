/**
 * How each admin_audit_log action reads on Home's Recent changes (the actions are cce-admin-service's AuditAction). An
 * action this build doesn't know reads as its own words ("SOME_NEW_THING" → "Some new thing").
 */
export const AUDIT_ACTIONS: Record<string, string> = {
  USER_CREATED: "Created user",
  USER_PROVISIONING_FAILED: "User creation failed",
  USER_SYNC_FAILED: "User change failed",
  USER_UPDATED: "Edited user details",
  USER_DEACTIVATED: "Deactivated user",
  USER_REACTIVATED: "Reactivated user",
  USER_ROLES_UPDATED: "Changed user's roles",
  USER_PASSWORD_RESET: "Sent password email",
  ROLE_CREATED: "Created role",
  ROLE_UPDATED: "Edited role details",
  ROLE_DELETED: "Deleted role",
  ROLE_MENUS_UPDATED: "Changed role menus",
  ROLE_PERMISSIONS_UPDATED: "Changed role permissions",
  MENU_CREATED: "Created menu",
  MENU_UPDATED: "Edited menu",
  MENU_ORDER_UPDATED: "Reordered menus",
  MENU_DELETED: "Deleted menu",
};

export function auditActionLabel(action: string): string {
  const known = AUDIT_ACTIONS[action];
  if (known) return known;
  const words = action.toLowerCase().replace(/_/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : action;
}

/** A failed change's own operation as a sentence: "role change" → "Role change failed"; a creation is "User creation failed". */
export function failedOperationLabel(operation: string | null): string {
  if (!operation) return "Change failed";
  if (operation === "creation") return "User creation failed";
  return `${operation[0].toUpperCase()}${operation.slice(1)} failed`;
}
