import { http, HttpResponse } from "msw";
import { MENU_CATALOG, type Menu } from "../lib/menuCatalog";
import { ALL_SCREEN_KEYS, SCREEN_CATALOG } from "../lib/screenCatalog";

const BASE = "*/admin/v1";

// Mirrors cce-admin-service/docs/api-reference.md's JSON examples. Toggleable flags let tests
// force the KEYCLOAK_ERROR / warnings paths without a real backend (U4).
export const failureFlags = {
  createUserEmailShouldFail: false, // invite email fails -> 201 + warnings
  createUserKeycloakShouldFail: false, // Keycloak down -> 502, nothing saved
};

export interface MockAccess {
  screenKeys: string[];
  otherRules: { httpMethod: string; uriPattern: string; description: string | null; category: string | null }[];
  incomplete: string[];
  outOfStep: boolean;
}

export interface MockAccessPut {
  screenKeys: string[];
  removeRules?: { httpMethod: string; uriPattern: string }[];
}

const emptyAccess = (): MockAccess => ({ screenKeys: [], otherRules: [], incomplete: [], outOfStep: false });

/** Mirrors the server: an empty or missing optional text field is stored as null. */
function blankToNull(value: string | undefined): string | null {
  return value && value.trim() ? value.trim() : null;
}

export interface MockUser {
  id: string;
  username: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  status: "ACTIVE" | "INACTIVE";
  roles: string[];
  facilityScope: string | null;
  isSystem?: boolean;
  attention: "INVITE_PENDING" | "INVITE_EXPIRED" | "RESET_PENDING" | "EMAIL_UNVERIFIED" | null;
  createdAt: string;
}

// The fixed list of menus the server knows (cce-admin-service MenuCatalog), from the console's own copy.
export type MockMenu = Menu;
const seedMenus = (): MockMenu[] => [...MENU_CATALOG];

// Mirrors cce-protocol-service's ProtocolDefinitionDto (see cce-admin-service docs/api-reference.md, Protocols).
export interface MockProtocol {
  id: string;
  url: string;
  version: string;
  canonical: string;
  status: "ACTIVE" | "RETIRED";
  loadedAt: string;
  definition: Record<string, unknown>;
}

const mockProtocol = (n: number, url: string, version: string, status: "ACTIVE" | "RETIRED", loadedAt: string): MockProtocol => ({
  id: `p-${n}`,
  url,
  version,
  canonical: `${url}|${version}`,
  status,
  loadedAt,
  definition: { resourceType: "PlanDefinition", url, version, status: "active", action: [{ id: "a1" }, { id: "a2" }] },
});

// Newest first is applied by the handler, as the real service does with sort=loadedAt,desc.
const seedProtocols = (): MockProtocol[] => [
  mockProtocol(1, "http://openphc.org/PlanDefinition/emr-service-protocol", "1.0.0", "ACTIVE", "2026-10-26T10:49:36Z"),
  mockProtocol(2, "http://openphc.org/PlanDefinition/anc", "2.1.0", "RETIRED", "2026-10-02T08:00:00Z"),
];

/**
 * GET /dashboard: the example in cce-admin-service docs/api-reference.md § Home dashboard, with concrete ids. Tests change
 * `mockDb.dashboard` for their own numbers, or switch `mockDb.dashboardVariant`.
 */
export function sampleDashboard() {
  return {
    generatedAt: "2026-12-04T10:15:00Z",
    people: {
      total: 42,
      active: 38,
      inactive: 4,
      attention: { INVITE_PENDING: 1, INVITE_EXPIRED: 2, RESET_PENDING: 0, EMAIL_UNVERIFIED: 1 },
      capped: false,
    },
    roles: {
      total: 6,
      withoutMembers: [{ id: "r-l2", name: "L2_SUPPORT", displayName: "L2 support" }],
    },
    checks: { database: "UP" } as { database: "UP" | "DOWN" },
    activity: {
      recent: [
        {
          id: "a-1",
          createdAt: "2026-12-04T09:58:12Z",
          actorUsername: "testadmin" as string | null,
          action: "USER_ROLES_UPDATED",
          entityType: "USER",
          entityId: "u-mira",
          entityLabel: "mira.live" as string | null,
        },
      ] as
        | {
            id: string;
            createdAt: string;
            actorUsername: string | null;
            action: string;
            entityType: string;
            entityId: string;
            entityLabel: string | null;
          }[]
        | null,
      failed: [
        {
          id: "f-1",
          createdAt: "2026-12-03T14:10:05Z",
          actorUsername: "testadmin" as string | null,
          action: "USER_PROVISIONING_FAILED",
          entityId: "kc-gone",
          username: "john.k" as string | null,
          operation: "creation" as string | null,
          reason: "Keycloak could not assign the roles" as string | null,
          personExists: false,
        },
      ] as
        | {
            id: string;
            createdAt: string;
            actorUsername: string | null;
            action: string;
            entityId: string;
            username: string | null;
            operation: string | null;
            reason: string | null;
            personExists: boolean;
          }[]
        | null,
      failedLast30Days: 1 as number | null,
    },
  };
}

export type MockDashboard = ReturnType<typeof sampleDashboard>;

/**
 * - `example`: mockDb.dashboard as it is;
 * - `partial`: the database could not be read (checks.database DOWN, the database parts null);
 * - `capped`: Keycloak returned its read limit of people;
 * - `keycloakDown`: 502 KEYCLOAK_ERROR.
 */
export type DashboardVariant = "example" | "partial" | "capped" | "keycloakDown";

function dashboardAnswer(base: MockDashboard, variant: DashboardVariant): MockDashboard {
  if (variant === "partial") {
    return {
      ...base,
      checks: { ...base.checks, database: "DOWN" },
      activity: { recent: null, failed: null, failedLast30Days: null },
    };
  }
  if (variant === "capped") return { ...base, people: { ...base.people, total: 1000, capped: true } };
  return base;
}

const seedRoles = () => [
  {
    id: "r-1",
    name: "SUPER_ADMIN",
    displayName: "Super Administrator",
    description: null as string | null,
    isSystem: true,
    createdAt: "2026-11-23T00:00:00Z",
    updatedAt: "2026-11-23T00:00:00Z",
  },
];

// Stateful in-memory stand-in for the backend's roles/menus, so create -> list -> delete flows can be
// tested. test-setup.ts calls resetMockDb() after every test. Request bodies are recorded so tests
// can assert exactly what the UI sent (e.g. the COMPLETE menuKeys set). The signed-in person's own tabs are not
// here: they come from the login token (test-utils/token.ts).
export const mockDb = {
  menus: seedMenus(),
  roles: seedRoles(),
  // role id -> the menu keys it holds (in Keycloak, as menu roles inside the role)
  roleMenus: {} as Record<string, string[]>,
  users: [] as MockUser[],
  // The next call to any /users/:id action answers with this error, once — lets a test stage 409s/502s.
  failNext: null as { status: number; code: string; message: string } | null,
  lastUserPut: null as Record<string, unknown> | null,
  lastStatusPatch: null as string | null,
  lastRolesPut: null as string[] | null,
  resetCalls: 0,
  userFetches: 0,
  lastUserPost: null as Record<string, unknown> | null,
  nextUserId: 1,
  // role id -> what GET /roles/:id/access answers (a role with no entry holds nothing)
  access: {} as Record<string, MockAccess>,
  // Names gateway already owns in api_permissions — the server refuses to create roles with them.
  reservedRoleNames: new Set(["COMPLIANCE_READ", "INSIGHTS_READ"]),
  rolesInUse: new Set<string>(),
  lastAccessPut: null as { roleId: string; body: MockAccessPut } | null,
  reindexCalls: [] as string[],
  nextRoleId: 2,
  protocols: seedProtocols(),
  nextProtocolId: 3,
  lastProtocolUpload: null as { planDefinitionJson: string } | null,
  protocolUploadCalls: 0,
  protocolListCalls: 0,
  // The next protocol call answers with this instead, once — a staged gateway 403, 5xx, etc.
  protocolFailNext: null as { status: number; body: unknown } | null,
  dashboard: sampleDashboard(),
  dashboardVariant: "example" as DashboardVariant,
  dashboardCalls: 0,
};

export function resetMockDb() {
  mockDb.menus = seedMenus();
  mockDb.roles = seedRoles();
  mockDb.roleMenus = {};
  mockDb.users = [];
  mockDb.failNext = null;
  mockDb.lastUserPut = null;
  mockDb.lastStatusPatch = null;
  mockDb.lastRolesPut = null;
  mockDb.resetCalls = 0;
  mockDb.userFetches = 0;
  mockDb.lastUserPost = null;
  mockDb.nextUserId = 1;
  mockDb.access = {};
  mockDb.rolesInUse = new Set();
  mockDb.lastAccessPut = null;
  mockDb.reindexCalls = [];
  mockDb.nextRoleId = 2;
  mockDb.protocols = seedProtocols();
  mockDb.nextProtocolId = 3;
  mockDb.lastProtocolUpload = null;
  mockDb.protocolUploadCalls = 0;
  mockDb.protocolListCalls = 0;
  mockDb.protocolFailNext = null;
  mockDb.dashboard = sampleDashboard();
  mockDb.dashboardVariant = "example";
  mockDb.dashboardCalls = 0;
  failureFlags.createUserEmailShouldFail = false;
  failureFlags.createUserKeycloakShouldFail = false;
}

/** Consumes mockDb.failNext, if a test staged one. */
function takeFailure() {
  const fail = mockDb.failNext;
  mockDb.failNext = null;
  return fail ? HttpResponse.json({ error: { code: fail.code, message: fail.message } }, { status: fail.status }) : null;
}

/** A staged protocol-call failure, consumed once (see mockDb.protocolFailNext). */
function takeProtocolFailure() {
  const fail = mockDb.protocolFailNext;
  mockDb.protocolFailNext = null;
  return fail ? HttpResponse.json(fail.body as Record<string, unknown>, { status: fail.status }) : null;
}

/** What the gateway actually answers in the two cases it answers itself (checked live). */
export const GATEWAY_403 = { status: 403, body: { error: "Forbidden", message: "Access denied: Insufficient permissions", status: 403 } };
/** The gateway's CORS refusal: an EMPTY 403 (checked live), before any permission check. */
export const GATEWAY_CORS_403 = { status: 403, body: null };
export const GATEWAY_DOWN_500 = {
  status: 500,
  body: { timestamp: "2026-11-26T11:48:46Z", path: "/v1/protocol/protocol-definitions", status: 500, error: "Internal Server Error", requestId: "r-1" },
};

const protocolError = (status: number, error: string, message: string) =>
  HttpResponse.json({ status, error, message, timestamp: "2026-11-26T11:00:00Z" }, { status });

const PROTOCOLS = "*/v1/protocol/protocol-definitions";

export const handlers = [
  // ---- cce-protocol-service, as reached through the gateway ---------------------------------------
  http.get(PROTOCOLS, ({ request }) => {
    mockDb.protocolListCalls += 1;
    const failure = takeProtocolFailure();
    if (failure) return failure;
    const url = new URL(request.url);
    const page = Number(url.searchParams.get("page") ?? 0);
    const size = Number(url.searchParams.get("size") ?? 20);
    const sorted = [...mockDb.protocols].sort((a, b) => b.loadedAt.localeCompare(a.loadedAt));
    return HttpResponse.json({
      content: sorted.slice(page * size, page * size + size),
      totalElements: sorted.length,
      totalPages: Math.max(1, Math.ceil(sorted.length / size)),
      number: page,
      size,
    });
  }),
  http.get(`${PROTOCOLS}/:id`, ({ params }) => {
    const failure = takeProtocolFailure();
    if (failure) return failure;
    const found = mockDb.protocols.find((p) => p.id === params.id);
    return found ? HttpResponse.json(found) : protocolError(404, "Not Found", `Protocol definition not found: ${String(params.id)}`);
  }),
  http.post(PROTOCOLS, async ({ request }) => {
    mockDb.protocolUploadCalls += 1;
    const body = (await request.json()) as { planDefinitionJson: string };
    mockDb.lastProtocolUpload = body;
    const failure = takeProtocolFailure();
    if (failure) return failure;
    let doc: { url?: string; version?: string };
    try {
      doc = JSON.parse(body.planDefinitionJson);
    } catch {
      return protocolError(422, "Unprocessable Entity", "HAPI-1861: Failed to parse JSON encoded FHIR content");
    }
    if (mockDb.protocols.some((p) => p.url === doc.url && p.version === doc.version)) {
      return protocolError(400, "Bad Request", `Protocol definition already exists for url=${doc.url}, version=${doc.version}`);
    }
    const created = mockProtocol(mockDb.nextProtocolId++, doc.url ?? "", doc.version ?? "", "ACTIVE", new Date().toISOString());
    created.definition = doc as Record<string, unknown>;
    mockDb.protocols.push(created);
    return HttpResponse.json(created, { status: 201 });
  }),
  // The real service answers 200 with an empty body.
  http.post(`${PROTOCOLS}/:id/rebuild-index`, ({ params }) => {
    mockDb.reindexCalls.push(String(params.id));
    const failure = takeProtocolFailure();
    if (failure) return failure;
    if (!mockDb.protocols.some((p) => p.id === params.id)) {
      return protocolError(404, "Not Found", `Protocol definition not found: ${String(params.id)}`);
    }
    return new HttpResponse(null, { status: 200 });
  }),
  http.post(`${PROTOCOLS}/:id/retire`, ({ params }) => {
    const failure = takeProtocolFailure();
    if (failure) return failure;
    const found = mockDb.protocols.find((p) => p.id === params.id);
    if (!found) return protocolError(404, "Not Found", `Protocol definition not found: ${String(params.id)}`);
    if (found.status === "RETIRED") return protocolError(409, "Conflict", `Protocol definition is already retired: ${found.id}`);
    found.status = "RETIRED";
    return HttpResponse.json(found);
  }),

  // ---- cce-admin-service ----------------------------------------------------------------------------
  // No GET /me, /me/menus or /menus: the console reads the signed-in user and its tabs from the login token, and keeps
  // the list of menus in code (lib/menuCatalog.ts). Any call to them fails the test (unhandled request).

  // Home's summary.
  http.get(`${BASE}/dashboard`, () => {
    mockDb.dashboardCalls += 1;
    if (mockDb.dashboardVariant === "keycloakDown") {
      return HttpResponse.json(
        { error: { code: "KEYCLOAK_ERROR", message: "Keycloak reading users failed" } },
        { status: 502 },
      );
    }
    return HttpResponse.json({ data: dashboardAnswer(mockDb.dashboard, mockDb.dashboardVariant) });
  }),

  // Mirrors GET /users: filters + server-side paging, newest first.
  http.get(`${BASE}/users`, ({ request }) => {
    const url = new URL(request.url);
    const q = url.searchParams.get("q")?.toLowerCase() ?? "";
    const status = url.searchParams.get("status");
    const roleId = url.searchParams.get("roleId");
    const facility = url.searchParams.get("facilityScope")?.toLowerCase();
    const attention = url.searchParams.get("attention")?.toUpperCase();
    const page = Number(url.searchParams.get("page") ?? 0);
    const pageSize = Number(url.searchParams.get("pageSize") ?? 20);
    const roleName = roleId ? mockDb.roles.find((r) => r.id === roleId)?.name : undefined;

    const filtered = [...mockDb.users]
      .filter((u) => !status || u.status === status.toUpperCase())
      .filter((u) => !roleId || (roleName !== undefined && u.roles.includes(roleName)))
      .filter((u) => !facility || (u.facilityScope ?? "").toLowerCase() === facility)
      .filter((u) => !attention || u.attention === attention)
      .filter(
        (u) => !q || [u.username, u.email, u.firstName, u.lastName].some((f) => (f ?? "").toLowerCase().includes(q)),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return HttpResponse.json({
      data: filtered.slice(page * pageSize, (page + 1) * pageSize),
      pagination: { page, pageSize, total: filtered.length },
    });
  }),

  // Mirrors POST /users' outcomes: 409s before anything happens, 502 = rolled back, 201 + warnings.
  http.post(`${BASE}/users`, async ({ request }) => {
    const body = (await request.json()) as {
      username: string;
      email: string;
      firstName?: string;
      lastName?: string;
      facilityScope?: string;
      roleIds: string[];
    };
    mockDb.lastUserPost = body;
    const email = body.email.toLowerCase();
    if (mockDb.users.some((u) => u.email === email)) {
      return HttpResponse.json({ error: { code: "EMAIL_IN_USE", message: `Email already in use: ${email}` } }, { status: 409 });
    }
    if (mockDb.users.some((u) => u.username === body.username.toLowerCase())) {
      return HttpResponse.json({ error: { code: "USERNAME_IN_USE", message: "Username already in use" } }, { status: 409 });
    }
    if (failureFlags.createUserKeycloakShouldFail) {
      return HttpResponse.json(
        { error: { code: "KEYCLOAK_ERROR", message: "Keycloak user creation failed" } },
        { status: 502 },
      );
    }
    const user: MockUser = {
      id: `u-${mockDb.nextUserId++}`,
      username: body.username.toLowerCase(),
      email,
      firstName: blankToNull(body.firstName), // like the server: a blank name is "not set"
      lastName: blankToNull(body.lastName),
      status: "ACTIVE",
      roles: body.roleIds.map((id) => mockDb.roles.find((r) => r.id === id)?.name ?? id).sort(),
      facilityScope: body.facilityScope ?? null,
      attention: failureFlags.createUserEmailShouldFail ? "INVITE_EXPIRED" : "INVITE_PENDING",
      createdAt: new Date().toISOString(),
    };
    mockDb.users.push(user);
    const warnings = failureFlags.createUserEmailShouldFail
      ? ["Invitation email could not be sent — use Reset Password to resend"]
      : undefined;
    return HttpResponse.json({ data: user, ...(warnings ? { warnings } : {}) }, { status: 201 });
  }),

  http.get(`${BASE}/users/:id`, ({ params }) => {
    mockDb.userFetches += 1;
    const user = mockDb.users.find((u) => u.id === params.id);
    if (!user) return HttpResponse.json({ error: { code: "USER_NOT_FOUND", message: "No such user" } }, { status: 404 });
    return HttpResponse.json({ data: user });
  }),

  // Mirrors PUT /users/:id (profile): email uniqueness 409, warnings when the verification email fails.
  http.put(`${BASE}/users/:id`, async ({ params, request }) => {
    const fail = takeFailure();
    if (fail) return fail;
    const user = mockDb.users.find((u) => u.id === params.id);
    if (!user) return HttpResponse.json({ error: { code: "USER_NOT_FOUND", message: "No such user" } }, { status: 404 });
    if (user.isSystem) {
      return HttpResponse.json(
        { error: { code: "SYSTEM_USER_IMMUTABLE", message: `System account ${user.username} cannot be edited, deactivated or have its roles changed from the console` } },
        { status: 409 },
      );
    }
    const body = (await request.json()) as { firstName?: string; lastName?: string; email: string; facilityScope?: string };
    mockDb.lastUserPut = body;
    const email = body.email.toLowerCase();
    if (mockDb.users.some((u) => u.id !== user.id && u.email === email)) {
      return HttpResponse.json({ error: { code: "EMAIL_IN_USE", message: `Email already in use: ${email}` } }, { status: 409 });
    }
    const emailChanged = email !== user.email;
    Object.assign(user, { firstName: blankToNull(body.firstName), lastName: blankToNull(body.lastName), email, facilityScope: body.facilityScope ?? null });
    const warnings =
      emailChanged && failureFlags.createUserEmailShouldFail
        ? ["The new email address was saved, but the verification email could not be sent — use Reset Password to resend"]
        : undefined;
    return HttpResponse.json({ data: user, ...(warnings ? { warnings } : {}) });
  }),

  http.patch(`${BASE}/users/:id/status`, async ({ params, request }) => {
    const fail = takeFailure();
    if (fail) return fail;
    const user = mockDb.users.find((u) => u.id === params.id);
    if (!user) return HttpResponse.json({ error: { code: "USER_NOT_FOUND", message: "No such user" } }, { status: 404 });
    if (user.isSystem) {
      return HttpResponse.json(
        { error: { code: "SYSTEM_USER_IMMUTABLE", message: `System account ${user.username} cannot be edited, deactivated or have its roles changed from the console` } },
        { status: 409 },
      );
    }
    const body = (await request.json()) as { status: "ACTIVE" | "INACTIVE" };
    mockDb.lastStatusPatch = body.status;
    user.status = body.status; // roles are kept, like the real endpoint
    return HttpResponse.json({ data: user });
  }),

  http.put(`${BASE}/users/:id/roles`, async ({ params, request }) => {
    const fail = takeFailure();
    if (fail) return fail;
    const user = mockDb.users.find((u) => u.id === params.id);
    if (!user) return HttpResponse.json({ error: { code: "USER_NOT_FOUND", message: "No such user" } }, { status: 404 });
    if (user.isSystem) {
      return HttpResponse.json(
        { error: { code: "SYSTEM_USER_IMMUTABLE", message: `System account ${user.username} cannot be edited, deactivated or have its roles changed from the console` } },
        { status: 409 },
      );
    }
    const body = (await request.json()) as { roleIds: string[] };
    mockDb.lastRolesPut = body.roleIds;
    user.roles = body.roleIds.map((rid) => mockDb.roles.find((r) => r.id === rid)?.name ?? rid).sort();
    return HttpResponse.json({ data: user });
  }),

  http.post(`${BASE}/users/:id/reset-password`, ({ params }) => {
    const fail = takeFailure();
    if (fail) return fail;
    const user = mockDb.users.find((u) => u.id === params.id);
    if (!user) return HttpResponse.json({ error: { code: "USER_NOT_FOUND", message: "No such user" } }, { status: 404 });
    if (user.status !== "ACTIVE") {
      return HttpResponse.json({ error: { code: "USER_NOT_ACTIVE", message: "User is not active" } }, { status: 409 });
    }
    mockDb.resetCalls += 1;
    return HttpResponse.json({ data: { sent: true } });
  }),

  // Like the service: the list and one role carry menuKeys (create and update responses do not).
  http.get(`${BASE}/roles`, () =>
    HttpResponse.json({ data: mockDb.roles.map((r) => ({ ...r, menuKeys: mockDb.roleMenus[r.id] ?? [], outOfStep: mockDb.access[r.id]?.outOfStep ?? false })) }),
  ),

  http.post(`${BASE}/roles`, async ({ request }) => {
    const body = (await request.json()) as { name: string; displayName: string; description?: string };
    if (mockDb.roles.some((r) => r.name === body.name)) {
      return HttpResponse.json(
        { error: { code: "DUPLICATE_ROLE_NAME", message: "Role name already in use" } },
        { status: 409 },
      );
    }
    if (mockDb.reservedRoleNames.has(body.name)) {
      return HttpResponse.json(
        { error: { code: "ROLE_NAME_RESERVED", message: "Name belongs to an existing gateway permission set" } },
        { status: 409 },
      );
    }
    const role = {
      id: `r-${mockDb.nextRoleId++}`,
      name: body.name,
      displayName: body.displayName,
      description: body.description ?? null,
      isSystem: false,
      createdAt: "2026-11-23T00:00:00Z",
      updatedAt: "2026-11-23T00:00:00Z",
    };
    mockDb.roles.push(role);
    return HttpResponse.json({ data: role }, { status: 201 });
  }),

  http.get(`${BASE}/roles/:id`, ({ params }) => {
    const role = mockDb.roles.find((r) => r.id === params.id);
    if (!role) {
      return HttpResponse.json({ error: { code: "ROLE_NOT_FOUND", message: "No such role" } }, { status: 404 });
    }
    return HttpResponse.json({ data: { ...role, menuKeys: mockDb.roleMenus[role.id] ?? [], outOfStep: mockDb.access[role.id]?.outOfStep ?? false } });
  }),

  http.delete(`${BASE}/roles/:id`, ({ params }) => {
    const role = mockDb.roles.find((r) => r.id === params.id);
    if (!role) {
      return HttpResponse.json({ error: { code: "ROLE_NOT_FOUND", message: "No such role" } }, { status: 404 });
    }
    if (role.isSystem) {
      return HttpResponse.json(
        { error: { code: "SYSTEM_ROLE_IMMUTABLE", message: "System role cannot be deleted" } },
        { status: 409 },
      );
    }
    if (mockDb.rolesInUse.has(role.id)) {
      return HttpResponse.json({ error: { code: "ROLE_IN_USE", message: "Role is still assigned" } }, { status: 409 });
    }
    mockDb.roles = mockDb.roles.filter((r) => r.id !== role.id);
    return new HttpResponse(null, { status: 204 });
  }),

  // Mirrors GET / PUT /roles/:id/access: screen keys, full replacement. Variants a test can stage: seed
  // mockDb.access[roleId] with outOfStep / incomplete / otherRules, or stage mockDb.failNext (409 / 502).
  http.get(`${BASE}/roles/:id/access`, ({ params }) => {
    const role = mockDb.roles.find((r) => r.id === params.id);
    if (!role) return HttpResponse.json({ error: { code: "ROLE_NOT_FOUND", message: "No such role" } }, { status: 404 });
    if (role.isSystem) {
      return HttpResponse.json({ data: { screenKeys: [...ALL_SCREEN_KEYS], otherRules: [], incomplete: [], outOfStep: false } });
    }
    return HttpResponse.json({ data: mockDb.access[role.id] ?? emptyAccess() });
  }),
  http.put(`${BASE}/roles/:id/access`, async ({ params, request }) => {
    const roleId = params.id as string;
    const body = (await request.json()) as MockAccessPut;
    mockDb.lastAccessPut = { roleId, body };
    const role = mockDb.roles.find((r) => r.id === roleId);
    if (!role) return HttpResponse.json({ error: { code: "ROLE_NOT_FOUND", message: "No such role" } }, { status: 404 });
    if (role.isSystem) {
      return HttpResponse.json(
        { error: { code: "SYSTEM_ROLE_IMMUTABLE", message: "System role cannot be modified" } },
        { status: 409 },
      );
    }
    const failure = takeFailure();
    if (failure) return failure;
    const unknown = body.screenKeys.find((key) => !ALL_SCREEN_KEYS.includes(key));
    if (unknown) {
      return HttpResponse.json({ error: { code: "SCREEN_NOT_FOUND", message: `No screen with key ${unknown}` } }, { status: 404 });
    }
    if (body.screenKeys.some((key) => ["admin-users", "admin-roles"].includes(key))) {
      return HttpResponse.json(
        { error: { code: "ADMIN_MENU_SUPER_ADMIN_ONLY", message: "Those tabs can only be assigned to SUPER_ADMIN" } },
        { status: 409 },
      );
    }
    if (body.screenKeys.length === 0 && mockDb.rolesInUse.has(roleId)) {
      return HttpResponse.json({ error: { code: "ROLE_IN_USE", message: "Users still hold this role; reassign them first" } }, { status: 409 });
    }
    const previous = mockDb.access[roleId] ?? emptyAccess();
    const removed = new Set((body.removeRules ?? []).map((r) => `${r.httpMethod} ${r.uriPattern}`));
    const saved: MockAccess = {
      screenKeys: ALL_SCREEN_KEYS.filter((key) => body.screenKeys.includes(key)),
      otherRules: previous.otherRules.filter((r) => !removed.has(`${r.httpMethod} ${r.uriPattern}`)),
      incomplete: [],
      outOfStep: false,
    };
    mockDb.access[roleId] = saved;
    // A role's menus follow its screens: the ones with a menu (and the admin tabs), as the real service does.
    const withMenu = new Set(SCREEN_CATALOG.filter((s) => s.hasMenu).map((s) => s.key));
    mockDb.roleMenus[roleId] = saved.screenKeys.filter((key) => withMenu.has(key));
    return HttpResponse.json({ data: saved });
  }),

  http.get(`${BASE}/health`, () => HttpResponse.json({ status: "UP" })),
];
