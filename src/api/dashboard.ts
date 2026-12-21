import { request } from "./client";
import type { Attention } from "./users";

/** A console role as the dashboard names it. */
export interface DashboardRole {
  id: string;
  name: string;
  displayName: string;
}

export interface RecentChange {
  id: string;
  createdAt: string;
  /** Empty for a change made by a script rather than a person. */
  actorUsername: string | null;
  action: string;
  entityType: string;
  entityId: string;
  /** The current username or role name, else the one kept in the audit row, else null. */
  entityLabel: string | null;
}

export interface FailedChange {
  id: string;
  createdAt: string;
  actorUsername: string | null;
  action: string;
  /** The person's Keycloak id. */
  entityId: string;
  username: string | null;
  /** "creation", or the operation that failed: "profile update", "deactivation", "reactivation", "role change". */
  operation: string | null;
  /** Keycloak's error message. */
  reason: string | null;
  /** Whether Keycloak has this person now. A failed creation is normally false: the account was deleted again. */
  personExists: boolean;
}

/**
 * GET /admin/v1/dashboard — see cce-admin-service docs/api-reference.md § Home dashboard. The `null` parts (the database
 * could not be read) are answers, not errors.
 */
export interface Dashboard {
  generatedAt: string;
  people: {
    total: number;
    active: number;
    inactive: number;
    attention: Record<Attention, number>;
    /** Keycloak returned its read limit (1000): there may be more, and every count is a lower bound. */
    capped: boolean;
  };
  roles: {
    total: number;
    withoutMembers: DashboardRole[];
  };
  checks: {
    database: "UP" | "DOWN";
  };
  activity: {
    recent: RecentChange[] | null;
    failed: FailedChange[] | null;
    failedLast30Days: number | null;
  };
}

export async function getDashboard(): Promise<Dashboard> {
  const res = await request<Dashboard>("/dashboard");
  return res.data;
}
