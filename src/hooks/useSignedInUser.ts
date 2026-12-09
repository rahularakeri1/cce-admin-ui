import { useSyncExternalStore } from "react";
import { getUserId, getUsername, subscribeToken } from "../auth/keycloak";

/**
 * The signed-in user, read from the access token: `preferred_username` for the header and `sub` (their Keycloak user id)
 * for "is this my own account?". Re-renders when the token changes. No call to the admin service.
 */
export function useSignedInUser(): { username: string | undefined; id: string | undefined } {
  const username = useSyncExternalStore(subscribeToken, getUsername);
  const id = useSyncExternalStore(subscribeToken, getUserId);
  return { username, id };
}
