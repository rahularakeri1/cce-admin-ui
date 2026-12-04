# Architecture Overview — Admin UI

> **CCE Admin UI** — Platform administration console (users, roles, menus, API permissions)
> **Status**: Design stage — no code yet.

Derived from `CCE_Admin_Module_PRD.pdf` §6, §8 and the sibling service's
[cce-admin-service/docs/architecture-overview.md](../../cce-admin-service/docs/architecture-overview.md),
which is the source of truth for the API this console calls. Where this document and that one
disagree, treat it as a bug in this document.

This console intentionally mirrors `cce-insights-ui`'s stack and conventions (same Keycloak PKCE
pattern, same TanStack Query usage, same Tailwind setup) since it's a peer console behind the same
`gateway-service` — see `cce-insights-ui/docs/architecture-overview.md` for the pattern this was
modeled on. The differences are deliberate, not oversights, and are called out explicitly below.

---

## 1. System Context

```mermaid
graph LR
    subgraph "Browser"
        AUI[Admin UI<br/>React 18 SPA<br/>port 3002]
    end
    subgraph "CCE Platform"
        KC[Keycloak<br/>realm cce]
        GW[gateway-service<br/>port 8090]
        AS[cce-admin-service<br/>port 8085]
    end

    AUI -- "1. PKCE login, client cce-admin-ui" --> KC
    AUI -- "2. Bearer /admin/v1/**" --> GW
    GW -- "3. proxy" --> AS

    style AUI fill:#3b82f6,color:#fff
    style GW fill:#8b5cf6,color:#fff
    style AS fill:#10b981,color:#fff
```

Unlike `cce-insights-ui`, authentication here is **mandatory**, not a build-time toggle — there is no
`VITE_AUTH_ENABLED=false` escape hatch (F-01). A platform administration console with no auth bypass
is a deliberate hardening choice, not an oversight; don't carry the insights-ui pattern over here.

## 2. Technology Stack

| Layer | Technology | Version | Notes vs. `cce-insights-ui` |
|---|---|---|---|
| Framework | React | 18.x | Same |
| Language | TypeScript | 5.x | Same |
| Build | Vite | 6.x | Same |
| Routing | React Router | 7.x | Same |
| Server state | TanStack Query | 5.x | Same — **no optimistic updates anywhere** (F-06), unlike patterns that assume client-side cache patching |
| Forms | React Hook Form 7 + Zod 3 | — | New — `cce-insights-ui` is read-only and has no forms |
| Tables | TanStack Table | 8.x | Same |
| Styling | Tailwind CSS | 4.x | Same |
| Icons | Heroicons | 2.x | Same |
| Dates | date-fns | 4.x | Same |
| Auth | `keycloak-js` 26, Authorization Code + PKCE (S256) | — | Same library; **mandatory**, own client id `cce-admin-ui`, `updateToken(70)` every 60s, plus a forced renewal when the browser tab comes back into view (§3) |
| Testing | Vitest + Testing Library + MSW | — | Same |
| Build/run | Docker: `node:20-alpine` build → `caddy:2-alpine` runtime, port `3002` | — | Same pattern, different port |

## 3. Application Architecture

```
main.tsx (initAuth() runs and resolves BEFORE render — F-01)
└── App.tsx (sidebar from the login token's menu keys + header from GET /me — improve/keycloak-menus phase 4)
    ├── /                → HomePage             (improve/home-dashboard: GET /dashboard + protocols, cards by tab)
    ├── /users           → UsersListPage        (F-10)
    ├── /users/new       → UserFormPage (create) (F-11)
    ├── /users/:id       → UserFormPage (edit)    (F-11)
    ├── /roles           → RolesListPage          (F-12: lists each role's menus as chips)
    ├── /roles/:id       → RoleDetailPage
    │   ├── Menus tab       (F-13)
    │   └── Permissions tab (F-14)
    ├── /protocols       → ProtocolsListPage      (Milestone 8)
    ├── /protocols/new   → ProtocolUploadPage     (Milestone 8)
    └── /protocols/:id   → ProtocolDetailPage     (Milestone 8: view, retire)
```

### The sidebar comes from the login token (improve/keycloak-menus phase 4)

> **History.** F-03 had a static Users / Roles / Menus sidebar. Milestone 7 replaced it with one built from
> `GET /me/menus?console=ADMIN`, so a role that carries only the Protocols tab sees only that tab. Phase 4 of
> improve/keycloak-menus keeps that behaviour but reads the tabs **from the login token** instead of asking the admin
> service. The separate **Menus** tab (a read-only list of the fixed pages) was then removed: the pages are static data, so
> each role's menus are shown on the **Roles** list instead and edited on the role's Menus tab. See [cce-admin-service design-keycloak-menus.md](../../cce-admin-service/docs/design-keycloak-menus.md).

**Who decides what.** Keycloak decides *which* tabs a person may see; this console's code decides how they look. Each tab
is a Keycloak client role `menu-<key>` on the client `cce-admin-ui`, and a console role (e.g. `SUPER_ADMIN`) *contains*
the menu roles of its tabs (a composite role). Keycloak then puts them in the access token by itself:

```json
"resource_access": { "cce-admin-ui": { "roles": ["menu-admin-users", "menu-admin-roles", "menu-admin-protocols"] } }
```

**The fixed tab list** (`lib/adminTabs.ts`). Labels, icons and order live in code; changing them is a release:

| Key | Label | Path | Icon | Order |
|---|---|---|---|---|
| `admin-users` | Users | `/users` | `UsersIcon` | 1 |
| `admin-roles` | Roles | `/roles` | `ShieldCheckIcon` | 2 |
| `admin-protocols` | Protocols | `/protocols` | `DocumentTextIcon` | 3 |

**Reading the token** (`auth/keycloak.ts`). The menu keys are the roles under
`tokenParsed.resource_access[<menu-roles client>].roles` that start with `menu-`, with the prefix taken off. Roles of
other clients, realm roles and roles without the prefix are ignored. The menu-roles client is `VITE_MENU_ROLES_CLIENT`
(default `cce-admin-ui`), kept apart from the login client `VITE_KEYCLOAK_CLIENT_ID` so that signing in through a test
copy of the client (e.g. `cce-admin-ui-menus`) still reads the menus held on `cce-admin-ui`.

`App.tsx` calls `useAdminMenus()`, which takes the fixed list and keeps only the tabs whose key the token holds, and:

- renders them as the sidebar, always in the fixed order above (never the token's order), each with its icon; a key this
  build has no tab for (an Insights page, a tab from a later release) is ignored;
- renders a route only for tabs the user has; any other URL redirects to **Home** (`/`), the landing page
  (improve/home-dashboard; before it, the first allowed tab was the landing page);
- puts **Home** first in the sidebar, above the tabs, for anyone with at least one tab. Home is not in the fixed tab
  list and has no menu key: it is not given or taken away in Keycloak, and its cards follow the tabs the person holds
  (see [pages-and-wireframes.md § Home](pages-and-wireframes.md#--home-improvehome-dashboard));
- shows a **"no access"** screen (with Sign out) when the token holds no tab — no Home either.

There is no loading or error state for the sidebar: the token is there before anything renders (F-01), and the sidebar
works even when the admin service is down (only the header's profile, from `GET /me`, then says it could not load).

**When a change shows.** The sidebar re-reads the token whenever keycloak-js reports a new one (`onAuthSuccess`,
`onAuthRefreshSuccess`, subscribed through `useSyncExternalStore`), so a tab another admin added or took away appears or
disappears at the person's next token renewal — no reload, and if they were on a tab they just lost they are moved to their
first allowed one. Renewals happen:

- every 60 s the console checks the token and renews it if it has under 70 s left (with Keycloak's 5-minute access
  token, about every 4 minutes);
- when the browser tab becomes visible again, the console forces a renewal (`updateToken(-1)`), at most once every 30 s;
- if a renewal fails (the session ended), the console sends the person to sign in again.

So a change reaches people within about 5 minutes, at once when they come back to the tab, or when they sign in again.
(While the realm still issues 12-hour tokens, the 60 s check renews only near expiry; the tab-focus renewal still picks
up a change when the person returns to the tab.)

Hiding a tab is convenience, not security: `cce-admin-service` refuses every management endpoint to anyone but
`SUPER_ADMIN` on its own, and `api_permissions` is still enforced at the gateway. A direct inline `403` (F-04)
remains the answer for an action a user reaches but may not perform.

### Layer responsibilities

| Layer | Responsibility | Rule |
|---|---|---|
| `pages/` | Route-level components | Compose `hooks/` + `components/`; never call `api/` directly (F-01–F-06) |
| `components/` | Visual rendering | Stateless where possible |
| `hooks/` | TanStack Query wrappers (and `useAdminMenus`, which reads the token, not the API) | One hook per API endpoint group; return `{ data, isLoading, error }` |
| `api/` | Typed `fetch` wrapper (`client.ts`) + one module per resource | No React dependencies; unwraps the `{data, pagination?}` / `{error:{code,message}}` envelope into `ApiError`. `protocolClient.ts` is the second wrapper (Milestone 8): `cce-protocol-service` is called **through the gateway** at `/v1/protocol`, with a different, un-enveloped body, so it maps the status (not the body) into `ApiError` |
| `auth/` | `keycloak-js` init, token renewal (60 s check, renew on tab focus), the menu keys in the token | `initAuth()` blocks render (F-01); components re-render on a new token through `subscribeToken` |
| `schemas/` | Zod schemas | Mirror backend validation (UPPER_SNAKE_CASE role names, email format, required fields) so a client-side error surfaces before a round trip, but server errors by `error.code` still render (milestone note) |
| `context/` | Current-user context from `GET /me` | Populates the header; the sidebar comes from `hooks/useAdminMenus.ts` (the login token's menu keys, §3) |

## 4. Data Flow — Mutation Lifecycle

```mermaid
sequenceDiagram
    participant Page as UserFormPage
    participant Hook as useCreateUser()
    participant API as api/users.ts
    participant AS as cce-admin-service (via gateway)

    Page->>Hook: mutate(formValues)
    Hook->>Hook: button shows pending state (F-06)
    Hook->>API: POST /admin/v1/users
    API->>AS: fetch with Bearer token
    alt 201 Created
        AS-->>API: { data: user }
        API-->>Hook: typed User
        Hook->>Hook: invalidate ['users'] query
        Hook-->>Page: success — navigate to /users
    else 409 EMAIL_IN_USE / 502 KEYCLOAK_SYNC_FAILED
        AS-->>API: { error: { code, message } }
        API-->>Hook: throws ApiError(code, message)
        Hook-->>Page: render inline by error.code (F-05)
    end
```

**No optimistic updates anywhere (F-06).** Every mutation waits for the server and invalidates the
relevant query on success rather than patching the cache client-side. Writes fan out to Keycloak and
the gateway and can fail midway (see the admin-service's
[consistency model](../../cce-admin-service/docs/architecture-overview.md#7-consistency-model)) — an
optimistic UI would show success for a request that then partially failed server-side.

### `KEYCLOAK_SYNC_FAILED` gets its own component (F-05)

A `502 KEYCLOAK_SYNC_FAILED` must never render as a generic error toast — it needs its own message
explaining what survived and the next step. What survived differs by operation, so the one shared
component (`SyncFailedNotice`, not duplicated — milestone note, F-11/F-14) has two wordings:

| `variant` | Used by | Meaning | Offers |
|---|---|---|---|
| `saved` (default) | Role Detail → Permissions tab | The edit **is** stored; only Keycloak is behind | **Re-sync** button |
| `not-saved` | User-create form | The whole creation was **rolled back**; nothing was stored | Nothing to re-sync — submit the form again |

Saying "your change was saved" after a rolled-back user creation would be false, hence the second
wording rather than reusing the first.

## 5. Error Handling

| HTTP Status | UI Behavior |
|---|---|
| `400 VALIDATION_ERROR` | Inline field errors (Zod mirrors server rules, but server errors still win by `error.code`) |
| `401 UNAUTHENTICATED` | Handled by the auth layer — token refresh or re-login, not a page-level error |
| `403 FORBIDDEN` | Shown **inline on the screen that made the call** (F-04) — never a global error page, since a role may be allowed to view a list but not a specific action on it |
| `404 USER_NOT_FOUND` / `ROLE_NOT_FOUND` / `MENU_NOT_FOUND` | "Not found" empty state on the detail page |
| `409 DUPLICATE_ROLE_NAME` / `EMAIL_IN_USE` / `ROLE_IN_USE` / `SYSTEM_ROLE_IMMUTABLE` / `ADMIN_MENU_REQUIRED` / `SUPER_ADMIN_MENU_REQUIRED` / `ADMIN_MENU_SUPER_ADMIN_ONLY` | Inline, next to the field or action that caused it |
| `502 KEYCLOAK_SYNC_FAILED` | Distinct component (§4) — never a generic toast |

## 6. State Management

| State type | Tool | Examples |
|---|---|---|
| Server state | TanStack Query | Users, roles, menus, permissions — all server-owned, no client mutation of cached data |
| Form state | React Hook Form + Zod | Create/edit forms |
| Signed-in person's tabs | The access token (`auth/keycloak.ts`, `useSyncExternalStore`) | The sidebar and route guard (§3); updates on every token renewal |
| Current user | Context, from `GET /me` | Header display only — does **not** drive sidebar visibility (§3). Header states: loading; signed in as `username (ROLE, …)` or `(no roles)`; `403` → "Your account has no access to the admin console" (Keycloak login worked, but there is no local `ACTIVE` user); any other error → "Could not load your profile" |
| UI state | `useState` | Active tab (Menus/Permissions), selected rows |

### Query key strategy

```typescript
['users', { status, roleId, facilityScope, q, page, pageSize }]
['users', userId]
['roles']
['roles', roleId]
['roles', roleId, 'menus']
['roles', roleId, 'permissions']
['menus']
['me']
['dashboard']                          // Home: GET /dashboard (improve/home-dashboard)
['protocols', 'list', 0, 200]          // Home's Protocols card: the same key shape as the Protocols tab,
                                       // so an upload or retire (which invalidates ['protocols']) refreshes it too
```

A role's Menus and Permissions tabs are **separate query keys** (not one combined "role detail"
fetch) — the two axes are independently editable and independently saved
([cce-admin-service architecture §2](../../cce-admin-service/docs/architecture-overview.md#2-why-two-independent-axes)),
so their caches should invalidate independently too.

## 7. Routing

```tsx
<Routes>
  <Route path="/" element={<HomePage />} />
  <Route path="/users" element={<UsersListPage />} />
  <Route path="/users/new" element={<UserFormPage mode="create" />} />
  <Route path="/users/:id" element={<UserFormPage mode="edit" />} />
  <Route path="/roles" element={<RolesListPage />} />
  <Route path="/roles/:id" element={<RoleDetailPage />} />
</Routes>
```

Sidebar: **Home** first (improve/home-dashboard), then the menu keys in the login token — **Users**, **Roles**,
**Protocols** for a `SUPER_ADMIN`, only the tabs a role carries for anyone else (see §3). `/` is Home, and any URL the person
has no tab for lands there. There is no `/menus` route: an old bookmark to the removed Menus screen lands on Home. What a user can actually *do* on a screen they reach is still governed by
`api_permissions`, surfaced as inline `403`s.

## 8. Deployment

Docker build-time `VITE_*` args (same pattern as `cce-insights-ui`) — see
[deployment-guide.md](deployment-guide.md). Each environment needs its own image build.

### Protocols (Milestone 8)

`/protocols` calls `cce-protocol-service` **directly through the gateway** with the user's own token — there is no
`cce-admin-service` endpoint in between, so the gateway's route and the role's permission rows are the only gate
(see [cce-admin-service architecture-overview.md §9.9](../../cce-admin-service/docs/architecture-overview.md#99-milestones-78--role-aware-console-and-protocol-management)).
`api/protocolClient.ts` therefore decides by HTTP status: three different things can answer (the protocol
service, the gateway's permission `403`, the gateway's *empty* `403` for a CORS-refused origin, and the gateway's bare
`500` when the protocol service is down), and
`lib/protocolErrors.ts` turns them into one plain sentence each (`forbidden`, `unavailable`, `duplicate`,
`rejected`, …). The upload's pre-flight checks live in `lib/planDefinition.ts` and run before any request.
