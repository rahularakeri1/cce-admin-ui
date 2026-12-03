// Keycloak only requires a username, so first and last name can both be empty (the API returns null).
// Anywhere a person is named on screen, fall back to the username rather than showing a blank.

interface Named {
  firstName: string | null;
  lastName: string | null;
}

/** "First Last", or "" when neither is set. */
export function fullName(user: Named): string {
  return [user.firstName, user.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
}

/** The name to show for a person: their full name, or their username when they have none. */
export function displayName(user: Named & { username: string }): string {
  return fullName(user) || user.username;
}
