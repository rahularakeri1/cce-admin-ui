/**
 * How each admin_audit_log action reads on Home's Recent changes (the actions are cce-admin-service's AuditAction). An
 * action this build doesn't know reads as its own words ("SOME_NEW_THING" → "Some new thing").
 */
export const AUDIT_ACTIONS: Record<string, string> = {
  USER_CREATED: "Created person",
  USER_PROVISIONING_FAILED: "Creation failed",
  USER_SYNC_FAILED: "Change failed",
  USER_UPDATED: "Edited person",
  USER_DEACTIVATED: "Deactivated person",
  USER_REACTIVATED: "Reactivated person",
  USER_ROLES_UPDATED: "Changed roles",
  USER_PASSWORD_RESET: "Sent password email",
  ROLE_CREATED: "Created role",
  ROLE_UPDATED: "Edited role",
  ROLE_DELETED: "Deleted role",
  ROLE_MENUS_UPDATED: "Changed role tabs",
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

/** "role change" → "Role change failed": a failed change's own operation, as a sentence. */
export function failedOperationLabel(operation: string | null): string {
  if (!operation) return "Change failed";
  return `${operation[0].toUpperCase()}${operation.slice(1)} failed`;
}
