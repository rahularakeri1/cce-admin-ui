import { useSyncExternalStore } from "react";
import { getMenuKeys, subscribeToken } from "../auth/keycloak";
import { canDo } from "../lib/can";

/** Whether the signed-in user's token allows this action (e.g. "admin-protocols:upload"). Re-reads on every token renewal. */
export function useCan(action: string): boolean {
  const menuKeys = useSyncExternalStore(subscribeToken, getMenuKeys);
  return canDo(menuKeys, action);
}
