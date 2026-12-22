# Architecture Overview — Admin UI

`cce-admin-ui` is the CCE admin console: a React single-page app where a `SUPER_ADMIN` manages users, roles, the menus each
role can see and the API calls each role may make, and where a role with the Protocols tab manages protocols.

It calls `cce-admin-service` for users and roles, and `cce-protocol-service` for protocols, always through
`gateway-service`. That service's [architecture-overview.md](../../cce-admin-service/docs/architecture-overview.md) is the
source of truth for the API; if this document disagrees with it, this document is wrong.

## Contents

- [1. How it fits](#1-how-it-fits)
- [2. Technology](#2-technology)
- [3. Screens and routes](#3-screens-and-routes)
- [4. The sidebar comes from the login token](#4-the-sidebar-comes-from-the-login-token)
- [5. Code layout](#5-code-layout)
- [6. How a change is saved](#6-how-a-change-is-saved)
- [7. Errors](#7-errors)
- [8. State and caching](#8-state-and-caching)
- [9. Protocols](#9-protocols)
- [10. Design decisions](#10-design-decisions)

## 1. How it fits

```mermaid
graph LR
    subgraph "Browser"
        AUI[Admin UI<br/>React SPA<br/>port 3002]
    end
    subgraph "CCE Platform"
        KC[Keycloak<br/>realm cce]
        GW[gateway-service<br/>port 8090]
        AS[cce-admin-service<br/>port 8085]
        PS[cce-protocol-service<br/>port 8091]
    end

    AUI -- "1. sign in (PKCE), client cce-admin-ui" --> KC
    AUI -- "2. Bearer /admin/v1/**" --> GW
    AUI -- "2. Bearer /v1/protocol/**" --> GW
    GW -- "3. route" --> AS
    GW -- "3. route" --> PS
```

Signing in is **mandatory**. Unlike `cce-insights-ui`, there is no build flag that turns authentication off: an
administration console must never run without it. `main.tsx` waits for Keycloak sign-in to finish before rendering
anything, so no screen and no API call can run without a token.

## 2. Technology

The console uses the same stack and conventions as `cce-insights-ui`, so both consoles are built and maintained the
same way.

| Layer | Technology |
|---|---|
| Framework | React 18, TypeScript 5 |
| Build | Vite 6 |
| Routing | React Router 7 |
| Server state | TanStack Query 5, with **no optimistic updates** (§6) |
| Forms | React Hook Form 7 + Zod 3 (`cce-insights-ui` has no forms) |
| Tables | TanStack Table 8 |
| Styling and icons | Tailwind CSS 4, Heroicons 2 |
| Dates | date-fns 4 |
| Sign-in | `keycloak-js` 26, Authorization Code + PKCE, own client `cce-admin-ui` |
| Tests | Vitest, Testing Library, MSW |

## 3. Screens and routes

```
main.tsx            signs in with Keycloak, then renders
└── App.tsx         sidebar and header from the login token (§4)
    ├── /                 HomePage            (GET /dashboard, and the protocols list, cards by tab)
    ├── /users            UsersListPage
    ├── /users/new        UserCreatePage
    ├── /users/:id        UserDetailPage
    ├── /roles            RolesListPage       (each role's menus shown as chips)
    ├── /roles/:id        RoleDetailPage
    │   └── (index)         Access tab
    ├── /protocols        ProtocolsListPage
    ├── /protocols/new    ProtocolUploadPage
    └── /protocols/:id    ProtocolDetailPage
```

A route exists only for the tabs the user has, plus Home (`/`), the landing page. Any other URL redirects to Home, so a
user is never sent to a page they may not open. Every screen is described in [pages-and-wireframes.md](pages-and-wireframes.md).

The header shows `Signed in as <username>`, read from the access token's `preferred_username`, the same way the
Insights UI does. The console does not call the admin service to learn who is signed in.

## 4. The sidebar comes from the login token

**Who decides what.** Keycloak decides *which* tabs a user may see; this console's code decides how they look. A
console role has a Keycloak group of the same name, which holds the role's menus as attributes and its members. A mapper
on the `cce-admin-ui` client (its dedicated scope) collects the admin tabs from all the user's groups and puts them into
the access token as the claim `cce_admin_menus`:

```json
"cce_admin_menus": ["admin-users", "admin-roles", "admin-protocols"]
```

See [cce-admin-service architecture-overview.md §3.3](../../cce-admin-service/docs/architecture-overview.md#33-menus)
for how roles and menus are kept in Keycloak.

**The fixed tab list** (`lib/adminTabs.ts`). Labels, icons and order live in code; changing them is a release.

| Key | Label | Path | Icon | Order |
|---|---|---|---|---|
| `admin-users` | Users | `/users` | `UsersIcon` | 1 |
| `admin-roles` | Roles | `/roles` | `ShieldCheckIcon` | 2 |
| `admin-protocols` | Protocols | `/protocols` | `DocumentTextIcon` | 3 |

**Every screen a role can be given** (`lib/screenCatalog.ts`). The Access tab needs all of them: the 7 Insights menus, the 3 Insights
screens that have no menu (Practitioners, Intelligence, Exports), the 3 admin tabs, and the Protocols actions (`admin-protocols:view`,
`:upload`, `:retire`, `:reindex`), each with key, group and label. They are fixed here, in code; the console does not ask the admin service
for them. The keys and labels must match cce-admin-service's `ScreenCatalog`
([api-reference.md, Screens](../../cce-admin-service/docs/api-reference.md#screens)): adding or renaming a screen changes both in the
same release. A key missing here gets no tick box; a key the service does not know cannot be saved.

**Reading the token** (`auth/keycloak.ts`). The menu keys are the values of `tokenParsed.cce_admin_menus` (a list; a
single string is read as a list of one). The token carries only this console's menus; the Insights menus are not in it.
The claim comes from a mapper on the sign-in client, so a test copy of the client needs the same mapper (the service's
`scripts/setup-realm-attributes.py` adds it with `ADMIN_MENU_CLIENT` set to the copy).

**Actions.** The token's `cce_admin_menus` also carries the Protocols action keys. `useCan("admin-protocols:upload")` (and `:retire`,
`:reindex`) says whether the user's role holds an action, and the Upload, Retire and Reindex buttons show only then. A token with
`admin-protocols` but no `admin-protocols:view` comes from a role saved before actions existed, and `useCan` answers yes to all three; the
gateway still refuses what the role has no rule for. The action keys are not tabs: the tab list ignores them.

`App.tsx` calls `useAdminMenus()`, which keeps only the tabs whose key the token holds, and:

- shows them in the fixed order above, whatever order the token lists them in; a key this build has no tab for (an
  Insights menu, for example) is ignored;
- puts **Home** first, above the tabs, for any user with at least one tab. Home is not in the fixed tab list and has no menu
  key: it is not given or taken away in Keycloak, and its cards follow the tabs the user holds
  (see [pages-and-wireframes.md § 1.1](pages-and-wireframes.md#11-home-));
- creates routes only for those tabs (§3), plus Home;
- shows a **"No access to the admin console"** screen, with Sign out, when the token holds no tab (no Home either).

The sidebar has no loading or error state: the token is there before anything renders, and the sidebar works even when
the admin service is down.

**When a change shows.** The sidebar re-reads the token whenever keycloak-js reports a new one, so a tab another admin
added or took away appears or disappears at the user's next token renewal, without a reload. A user on a tab they just
lost is moved to Home. The console renews the token:

- when the browser tab becomes visible again (a forced renewal, at most once every 30 seconds);
- when the token has less than 70 seconds left (checked every 60 seconds);
- on a page reload or a new sign-in.

How long a token lives is a realm setting
([cce-admin-service deployment-guide.md](../../cce-admin-service/docs/deployment-guide.md#keycloak-realm-setup-once-per-environment)).
If a renewal fails because the session has ended, for example after the user was deactivated, the console sends the
user to sign in again.

Hiding a tab is convenience, not security. `cce-admin-service` refuses every management endpoint to every role but
`SUPER_ADMIN`, and the gateway enforces `api_permissions` on every call.

## 5. Code layout

| Folder | Responsibility | Rule |
|---|---|---|
| `pages/` | One component per screen | Uses `hooks/` and `components/`; never calls `api/` directly |
| `components/` | Shared pieces (`KeycloakErrorNotice`, `InlineForbidden`) | No data fetching |
| `hooks/` | TanStack Query wrappers, one per endpoint group; `useAdminMenus` and `useSignedInUser` read the token, not the API | Query hooks return `{ data, isLoading, error }` |
| `api/` | Typed `fetch` wrappers, one module per resource | No React. `client.ts` handles the admin service's `{ data, pagination?, warnings? }` and `{ error: { code, message } }` bodies; `protocolClient.ts` handles the protocol service, whose bodies differ, by HTTP status |
| `auth/` | Keycloak sign-in, token renewal, menu keys from the token | Sign-in completes before render |
| `schemas/` | Zod schemas | Mirror the server's rules (for example `UPPER_SNAKE_CASE` role names) so a mistake shows before a request; the server's answer still wins |
| `lib/` | Plain helpers: tab list, list of every menu, attention labels, user display name, protocol checks and error wording | No React state |

## 6. How a change is saved

```mermaid
sequenceDiagram
    participant Page as UserCreatePage
    participant Hook as useCreateUser()
    participant API as api/users.ts
    participant AS as cce-admin-service (via gateway)

    Page->>Hook: mutate(form values)
    Hook->>Hook: button shows a pending state
    Hook->>API: POST /admin/v1/users
    API->>AS: fetch with Bearer token
    alt 201 Created
        AS-->>API: { data: user, warnings? }
        API-->>Hook: created user and warnings
        Hook->>Hook: refresh the users list query
        Hook-->>Page: show the "User created" confirmation
    else 409 EMAIL_IN_USE or 502 KEYCLOAK_ERROR
        AS-->>API: { error: { code, message } }
        API-->>Hook: throws ApiError(status, code, message)
        Hook-->>Page: show the error where it belongs
    end
```

**No optimistic updates.** Every change waits for the server. On success the console refreshes the affected queries or
shows the server's own response, never what it sent. Writes go to Keycloak and can fail part-way (see
[cce-admin-service architecture-overview.md §6](../../cce-admin-service/docs/architecture-overview.md#6-when-a-change-fails-half-way)),
so showing success early could show something that never happened.

**`KEYCLOAK_ERROR` has its own component.** A `502 KEYCLOAK_ERROR` always means a Keycloak call failed and nothing was
saved. One shared component, `KeycloakErrorNotice`, says exactly that: nothing was saved, check that Keycloak is
reachable, then try again. The user-create form, every user-detail action, the role's Access tab
use it, and each keeps what was entered so trying again is one click.

## 7. Errors

Each screen decides by `error.code`, not only by HTTP status, because several codes share a status.

| Answer | What the console does |
|---|---|
| `400 VALIDATION_ERROR` | Shows the message on the field or form. Zod catches most of these before the request |
| `401 UNAUTHENTICATED` | Handled by sign-in: the token is renewed, or the user signs in again |
| `403 FORBIDDEN` | Shown **inline, on the screen that made the call**, never as a global error page |
| `404 USER_NOT_FOUND` / `ROLE_NOT_FOUND` | A "not found" message on the detail screen |
| `409` codes (`EMAIL_IN_USE`, `USERNAME_IN_USE`, `DUPLICATE_ROLE_NAME`, `ROLE_NAME_RESERVED`, `ROLE_IN_USE`, `SYSTEM_ROLE_IMMUTABLE`, `SYSTEM_USER_IMMUTABLE`, `LAST_SUPER_ADMIN`, the menu rules, …) | Shown next to the field or action that caused it |
| `502 KEYCLOAK_ERROR` | `KeycloakErrorNotice` (§6) |

The full list of codes is in
[cce-admin-service api-reference.md](../../cce-admin-service/docs/api-reference.md#error-codes).

## 8. State and caching

| State | Where it lives | Examples |
|---|---|---|
| Server data | TanStack Query | Users, roles, each role's access, protocols |
| Form input | React Hook Form + Zod | Create and edit forms |
| The user's tabs | The access token (`auth/keycloak.ts`) | Sidebar and routes (§4); updates on every token renewal |
| The signed-in user | The access token (`auth/keycloak.ts`) | Header (`preferred_username`), and the "is this my own account?" check on the user detail screen (`sub`) |
| Screen state | `useState` | Applied filters, open confirm dialogs |

Query keys:

```typescript
['users', { status, roleId, facilityScope, attention, q, page, pageSize }]
['users', userId]
['roles']
['roles', roleId]
['roles', roleId, 'access']
['dashboard']                         // Home: GET /dashboard
['protocols', 'list', 0, 200]         // Home's Protocols card: the same key shape as the Protocols tab,
                                      // so an upload or retire (which invalidates ['protocols']) refreshes it too
```

A role's access has **one key** (`['roles', roleId, 'access']`) because the screens are saved together: one save writes the menu and the
rows ([cce-admin-service architecture-overview.md §10.1](../../cce-admin-service/docs/architecture-overview.md#101-one-tick-sets-the-menu-and-its-data)).
Saving it refreshes the role list too, since the Roles list shows each role's menus and its out-of-step badge.

## 9. Protocols

The Protocols screens call `cce-protocol-service` **through the gateway**, with the user's own token. No admin-service
endpoint sits in between, so the gateway's route and the role's `api_permissions` rows are the only gate (see
[cce-admin-service architecture-overview.md §7](../../cce-admin-service/docs/architecture-overview.md#7-protocol-management)).

Several different things can answer these calls, so `api/protocolClient.ts` decides by HTTP status:

- the protocol service itself (success, `400`, `404`, `409`, `422`);
- the gateway's `403` with a JSON body, when the role has no matching rule;
- the gateway's **empty** `403`, when the console's origin is not in the gateway's allowed origins (CORS);
- a `5xx` or a network failure, when the protocol service is down.

`lib/protocolErrors.ts` turns each into one plain sentence. The upload's checks run in the browser before anything is
sent (`lib/planDefinition.ts`). The screens are described in
[pages-and-wireframes.md](pages-and-wireframes.md#4-protocols).

## 10. Design decisions

| Decision | Why |
|---|---|
| A flat list of menu keys per role | Each console draws its own screens; a flat list is all a role needs to say which ones it may open |
| One Access tab per role (one tick per screen), no separate Menus and Permissions tabs | A menu and its data are one decision: a menu can never show a screen whose data the gateway refuses, and the admin never types an API path |
| Upload, Retire and Reindex buttons follow action keys in the token | A role can view protocols without changing them; the gateway still refuses a call the role has no rule for |
| No `GET /me` or `GET /menus`: the header and sidebar read the login token, and the list of menus is in code (`lib/menuCatalog.ts`) | The token already holds the user and their menus, and the list of menus is fixed in code on both sides, so the calls added nothing |
| Home is first in the sidebar but is not a menu: no key, nothing to assign in Keycloak | Every user with a tab needs a landing page that never sends them to a forbidden one, and its cards already follow the tabs they hold |
| Home reads one summary (`GET /dashboard`) and counts protocols itself | The service has no protocol endpoints; the console reads `cce-protocol-service` through the gateway, as the Protocols tab does, so one slow source never blanks the other cards |
| A sidebar from the login token, with Users, Roles and Protocols | A role sees only the tabs it holds; Protocols was added for protocol management |
