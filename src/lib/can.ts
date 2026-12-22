import { PROTOCOLS_KEY } from "./screenCatalog";

const PROTOCOL_ACTION_PREFIX = `${PROTOCOLS_KEY}:`;

/**
 * Whether a token holding these menu keys may use an action such as "admin-protocols:upload" (docs/architecture-overview.md §4).
 * LEGACY: a token with `admin-protocols` but not `admin-protocols:view` comes from a role saved before actions existed, so
 * every Protocols action is shown (the gateway still refuses what the role has no rule for).
 */
export function canDo(menuKeys: readonly string[], action: string): boolean {
  const held = new Set(menuKeys);
  if (held.has(action)) return true;
  return action.startsWith(PROTOCOL_ACTION_PREFIX) && held.has(PROTOCOLS_KEY) && !held.has(`${PROTOCOL_ACTION_PREFIX}view`);
}
