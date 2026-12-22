# Pages and Wireframes — Admin UI

What each screen of the admin console shows and does. The wireframes are structural sketches, not pixel designs. The
endpoints behind each screen are in
[cce-admin-service api-reference.md](../../cce-admin-service/docs/api-reference.md).

## Contents

- [1. Sidebar and landing](#1-sidebar-and-landing)
  - [1.1 Home (`/`)](#11-home-)
- [2. Users](#2-users)
  - [2.1 Users list (`/users`)](#21-users-list-users)
  - [2.2 New user (`/users/new`)](#22-new-user-usersnew)
  - [2.3 User detail (`/users/:id`)](#23-user-detail-usersid)
- [3. Roles](#3-roles)
  - [3.1 Roles list (`/roles`)](#31-roles-list-roles)
  - [3.2 Role detail (`/roles/:id`)](#32-role-detail-rolesid)
- [4. Protocols](#4-protocols)
- [5. Rules for every screen](#5-rules-for-every-screen)

## 1. Sidebar and landing

- **Tabs from the login token.** The console has three tabs, always in this order: **Users**, **Roles**, **Protocols**.
  A user sees the ones their token holds (the claim `cce_admin_menus`, with the keys `admin-users`, `admin-roles` and
  `admin-protocols`). A `SUPER_ADMIN` sees all three; any other role sees only the tabs it holds.
  The sidebar never asks the admin service, so it works even when that service is down. See
  [architecture-overview.md §4](architecture-overview.md#4-the-sidebar-comes-from-the-login-token).
- **Home.** **Home** is first in the sidebar, above the tabs, for every user with at least one tab. It is not a tab: it has
  no menu key and nothing to give or take away in Keycloak (see [1.1](#11-home-)).
- **Landing.** After sign-in a user lands on **Home** (`/`). A URL for a tab they don't have, and an old `/menus`
  bookmark, redirect there too.
- **No tabs.** A user whose token holds no tab sees "No access to the admin console" with a Sign out button, and no Home.
- **When a change shows.** A tab added to or removed from a user's role shows at their next token renewal: straight away
  when they come back to the browser tab, or when they sign in again. No reload is needed.
- Hiding a tab is convenience, not security: the server still refuses calls the user may not make.

### 1.1 Home (`/`)

The page every user with at least one admin tab lands on after sign-in. It answers three questions: what state the console is in, what needs attention,
and what changed recently. It only reads; every action happens on the page a link leads to.

```
Home                                                          updated 10:15 [Refresh]
The state of the console, what needs attention, and what changed recently

OVERVIEW
┌──────────────────────────┬──────────────────────────┬──────────────────────────┐
│ [users]                  │ [shield]                 │ [document]               │
│ Users (i)                │ Roles (i)                │ Protocols (i)            │
│ 42                       │ 6                        │ 7                        │
│ 38 active · 4 inactive   │ console roles            │ 5 active · 2 retired     │
│ ┌──────────────────────┐ │ ┌──────────────────────┐ │ ┌──────────────────────┐ │
│ │ ⚠ Needs attention    │ │ │ ⓘ No members         │ │ │ ⚠ 2 active versions  │ │
│ │   2 invite expired   │ │ │   L2_SUPPORT         │ │ │   of one protocol    │ │
│ │   1 email not        │ │ │   Nobody holds these │ │ │   …/PlanDefinition/  │ │
│ │     verified         │ │ │   roles yet.         │ │ │   anc 1.0.0, 1.1.0   │ │
│ └──────────────────────┘ │ └──────────────────────┘ │ └──────────────────────┘ │
└──────────────────────────┴──────────────────────────┴──────────────────────────┘

ACTIVITY
┌─ Recent changes ─────────────────────────────────────────────────────────────┐
│ ⚠ 1 failed change in the last 30 days                                 [Show] │
│ ACTION                APPLIES TO     CHANGED BY   DATE & TIME                │
│ Changed user's roles  mira.live      testadmin    04 Dec 2026, 09:58         │
│                                                   17 minutes ago             │
│ Created role          DATA_OPS       testadmin    03 Dec 2026, 10:00         │
│                                                   yesterday                  │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Look.** Home follows the Insights console's Dashboard so the two read as one product: a page header with a one-line
description, small uppercase section labels (*Overview*, *Activity*), and one rounded card of tiles split by
hairlines. Each tile has a tinted icon chip, a title with an ⓘ right beside it (not in the card's corner) whose tooltip says
how the figure is worked out, a big number (itself the link to the page that lists it) and one context line; warnings sit under the context in an amber box. A tile that is still
loading shows a dash, and a protocol manager's Overview has just the Protocols tile. Recent changes is a card with a header
bar.

- **Who sees what.** Home is not a tab from the token: it is shown to every user who has at least one admin tab (a user
  with none still gets "No access to the admin console"). Its cards follow the user's tabs:

  | Card | Shown when the token holds | Data |
  |---|---|---|
  | Users, Roles, Recent changes | `admin-users` (only `SUPER_ADMIN` can hold it) | `GET /admin/v1/dashboard`, one call |
  | Protocols | `admin-protocols` | `cce-protocol-service` through the gateway, as on the Protocols tab |

  So a `SUPER_ADMIN` sees every card, and a protocol manager sees only the Protocols card. The endpoint and every field:
  [cce-admin-service api-reference.md § Home dashboard](../../cce-admin-service/docs/api-reference.md#home-dashboard).
- **Notices look the same everywhere.** Every note under a tile is one component: an icon and a bold title, then one line per
  item (each a link), then a small hint saying what it means or what to do. An **amber ⚠** note is something to act on
  (Needs attention, N active versions of one protocol, and the failed-changes bar in Activity share its
  colours); a **grey ⓘ** note is only good to know (No members). Warnings come before notes, so the first box starts at the same
  height in every tile, and the last box in a tile grows to the tile's bottom so the boxes end level. A long URL wraps after a "/",
  never inside a word. Small grey remarks that aren't notices (the 1000 cap, "counts cover the newest 200") sit right under the
  count line.
- **Users.** Total (the big number), active and inactive (the context line), and one line per `attention` state that is not zero (same labels as the Users list:
  Invitation pending, Invite expired, Password reset pending, Email not verified). Each number links to the Users list
  already filtered: `/users?status=INACTIVE`, `/users?attention=INVITE_EXPIRED`, … When `people.capped` is true the total
  reads "1000+" with a note that the counts cover the first 1000 users Keycloak returned.
- **Roles.** The number of console roles, and the roles nobody holds (informational, each links to `/roles/:id`).
- **Protocols.** Reads the list once (`page=0&size=200`, newest first). The big number is the total the protocol service reports; under it, **N active · N retired** (the status names the Protocols tab uses), counted over what was read. A protocol **URL with
  more than one ACTIVE version** is a warning (patients are enrolled on both); each version links to its detail page, where
  it can be retired. With more than 200 protocols the counts say they cover the newest 200 of the total. If the protocol
  service can't be reached, only this card says "Protocol service unavailable" with a Retry; a gateway `403` says the role
  may not read protocols. The messages are the same as on the Protocols tab (`lib/protocolErrors.ts`).
- **No system checks.** Home does not show the database, email-server or brute-force checks. `GET /dashboard` returns only
  `checks.database`, which Home uses to word "the database can't be read" in the Roles tile and Recent changes.
- **Recent changes.** The last 10 audit rows, as a table with four plainly named columns, in this order:
  **Action** (a readable sentence per action, e.g. `USER_ROLES_UPDATED` → "Changed user's roles", kept in
  `lib/auditActions.ts`), **Applies to** (`entityLabel`, linking to `/users/:id` or `/roles/:id`; the short id when there is
  no label; no link for anything else), **Changed by** (`actorUsername`, or
  "System (script)" when empty) and **Date & time** (the full date and time, with how long ago under it).
  There is no full audit screen yet, so there is no "View all" link.
- **Failed changes.** When `failedLast30Days` is above zero, a warning "⚠ N failed changes in the last 30 days" with
  **Show** expands a table from `activity.failed` (at most 20; "showing 20 of N" when there are more), with the same
  column order as Recent changes:

  ```
  ⚠ 3 failed changes in the last 30 days  [Hide ▴]
  WHAT FAILED                  USER     CHANGED BY   DATE & TIME         NEXT STEP
  Role change failed           mira.live testadmin   04 Dec 2026, 09:58  Open user
    timeout                                          yesterday
  User creation failed         john.k   testadmin    03 Dec 2026, 14:10  Account removed — Create again
    Keycloak could not assign                        2 days ago
    the roles
  ```

  What failed is `failedOperationLabel` ("Role change failed"; a creation is "User creation failed"), with Keycloak's reason
  under it in small text. **Next step:** when `personExists` is true the row links to `/users/:id` ("Open user"; the tooltip
  says Keycloak may not match what was asked); when it is false (a failed creation, whose account was deleted again) it says
  "Account removed" and links to **New user** (`/users/new`). A failed creation can't appear in a filtered Users list, because
  the account no longer exists, so the list lives here.
- **Partial data.** When the database could not be read, Recent changes says it
  couldn't be loaded; the other cards still show.
- **Errors.** `502 KEYCLOAK_ERROR` shows one banner across the admin cards: "Keycloak can't be reached — users and
  roles can't be shown right now"; the Protocols card still loads on its own. A `403` shows inline in the card area (F-04).
  Any other error: "Couldn't load the summary" with Retry.
- **Freshness.** Loaded when Home opens; **Refresh** reloads both the summary and the protocols. No automatic refresh.
  "updated HH:MM" is the summary's `generatedAt`. Uploading or retiring a protocol elsewhere in the console refreshes the
  Protocols card the next time Home is shown (they share the protocols query).
- **Loading.** Each card shows its own placeholder until its data arrives; one slow source never blanks the others.

## 2. Users

### 2.1 Users list (`/users`)

```
┌─ Users ──────────────────────────────────────────────────── [+ New user] ─┐
│ Search [name, username or email]  Status [Any ▾]  Role [Any ▾]  Facility [__] │
│                                                          [Apply] [Reset]  │
├───────────────────────────────────────────────────────────────────────────┤
│ Name           Email            Roles           Facility Status  Attention │
│ Jane Doe       jdoe@moh.rw      FACILITY_ADMIN  Kigali   Active            │
│ asmith         asmith@moh.rw    FACILITY_ADMIN  Huye     Active  Invitation│
│                                                                  pending   │
│                                                          [Resend invite]   │
│ Bootstrap Admin [System] admin@moh.rw SUPER_ADMIN        Active            │
├───────────────────────────────────────────────────────────────────────────┤
│ Showing 1–20 of 25                                      [Previous] [Next] │
└───────────────────────────────────────────────────────────────────────────┘
```

- **Columns:** name (the username when no name is set; the username also shows under a name), email, roles, facility,
  status, attention. A system account carries a **System** badge.
- **Filters** map to `GET /users` query parameters and are applied by the server. They take effect on **Apply**, not on
  every keystroke, and **Reset** clears them. Search matches name, username or email, ignoring letter case.
- **Attention filter.** *Any*, *Invitation pending*, *Invite expired*, *Password reset pending* or *Email not verified*
  (`attention=INVITE_PENDING`, `INVITE_EXPIRED`, `RESET_PENDING`, `EMAIL_UNVERIFIED`).
- **Filters live in the address.** The page reads `status`, `roleId`, `facilityScope`, `attention` and `q` from the URL when it
  opens, so Home's links (`/users?attention=INVITE_EXPIRED`) land on a filtered list. Apply and Reset write the filters back to
  the URL, so the address always matches what is shown and Back works. Unknown values are ignored.
- **Paging** is done by the server: 20 users a page, newest first, with **Previous** / **Next** and "Showing 21–25 of
  25". The current rows stay on screen while the next page loads.
- **Attention.** The admin service works out from Keycloak whether a user needs a resend, and the column shows it:

  | Value | Label | Action |
  |---|---|---|
  | `INVITE_PENDING` | Invitation pending | Resend invite |
  | `INVITE_EXPIRED` | Invite expired | Resend invite |
  | `RESET_PENDING` | Password reset pending | Resend reset |
  | `EMAIL_UNVERIFIED` | Email not verified | Resend verification |

  Every action calls `POST /users/:id/reset-password` and shows "sent" or the error in the row. Keycloak owns
  sign-ins, so the console shows no last-login time.
- **Everything else is on the detail screen.** The name links to `/users/:id`. Status and role changes are not on the
  list, because they need room for confirmations and errors.

### 2.2 New user (`/users/new`)

```
┌─ New user ─────────────────────────────────────────┐
│ Username *      [___________]                      │
│ Email *         [___________]                      │
│ First name      [___________]                      │
│ Last name       [___________]                      │
│ Facility scope  [___________]  (free text)         │
│ Roles           [ ] FACILITY_ADMIN                 │
│                 [ ] SUPER_ADMIN                    │
│                                                    │
│                 [Cancel]   [Create user]           │
└────────────────────────────────────────────────────┘
```

- **Only username and email are required.** Keycloak needs only a username; the email is required because the
  invitation and every password reset is an email. A user may have no roles. Where a user has no name, the console
  shows their username instead (`lib/userName.ts`).
- **One request.** `POST /users` creates the Keycloak account, sets the facility scope, assigns the roles and sends the
  invitation email. The button shows a pending state until the answer arrives.
- **Errors land on their field:** `409 USERNAME_IN_USE` on Username, `409 EMAIL_IN_USE` on Email. A
  `502 KEYCLOAK_ERROR` shows the shared "nothing was saved" notice. The form keeps what was typed.
- **After `201`** the form is replaced by a "User created" confirmation (name, email, roles, and "An invitation email
  was sent. The link is valid for 72 hours."), with **View user**, **Back to users** and **Create another**.
- **`201` with a warning** (the invitation email could not be sent): the same confirmation with an amber banner showing
  the warning. The user is created and shows "Invite expired" on the Users list, so the resend is one click away.

### 2.3 User detail (`/users/:id`)

The screen shows the user's name, username, email and status, then four sections. Each has its own button, pending
state and error message, so a failure in one never hides the others.

| Section | What it does | Endpoint |
|---|---|---|
| **Profile** | First and last name, email, facility scope. The username is shown as permanent. Save is enabled only after a change. Changing the email shows a hint that it will be marked unverified and a verification email sent | `PUT /users/:id` |
| **Roles** | A checklist; Save sends the complete set and is enabled only after a change | `PUT /users/:id/roles` |
| **Status** | Deactivate or Reactivate, with a confirmation in place. There is no Deactivate button on the user's own account (the user's id compared with the token's `sub`) | `PATCH /users/:id/status` |
| **Password & invitation** | "Resend invitation" for a user who never set a password, "Send password reset email" otherwise. Asks first. Not available for an inactive user, with the reason shown | `POST /users/:id/reset-password` |

- Server refusals appear in the section that made the call, for example `LAST_SUPER_ADMIN` under Roles or Status and
  `EMAIL_IN_USE` under Profile. A `502 KEYCLOAK_ERROR` shows the shared notice and keeps the entered values.
- **System accounts are read-only.** For a user with `isSystem` (the bootstrap admin) the screen shows a "System
  account" note and a **System** badge; profile fields are read-only, role boxes are disabled, there are no Save buttons,
  and the Status section says system accounts can't be deactivated. Only **Password & invitation** stays active, because
  a reset is the recovery path. The server enforces the same rule (`409 SYSTEM_USER_IMMUTABLE`); the screen simply
  doesn't offer what would be refused.

## 3. Roles

### 3.1 Roles list (`/roles`)

```
┌─ Roles ─────────────────────────────────────────────── [+ New role] ─┐
│ Name               Display name             Menus                    │
│ 🔒 SUPER_ADMIN      Super Administrator      Dashboard … Users  [View] │
│    FACILITY_ADMIN   Facility Administrator   Dashboard Facilities     │
│    ⚠ Out of step                                  [Edit] [Delete]   │
├─ New role ───────────────────────────────────────────────────────────┤
│ Name *          [UPPER_SNAKE_CASE]  "The name is permanent"          │
│ Display name *  [___________]                                        │
│ Description     [___________]                                        │
└──────────────────────────────────────────────────────────────────────┘
```

- **Menus column.** Each role's menus as chips: labels from the console's list of menus (`lib/menuCatalog.ts`), from
  the `menuKeys` of each role in the one `GET /roles` call (no call per row). Insights
  menus and admin tabs differ by colour and tooltip. A role with none says "No menus"; a role the service sent without
  `menuKeys` shows a dash. Saving a role's access refreshes the list.
- **Out of step badge.** A role the service reports as `outOfStep` (its gateway rows do not match its screens) shows a warning badge under
  its name; its Edit opens the Access tab, which says why and offers a Repair button.
- **Edit** opens the role's screen. **Delete** asks "Delete NAME?" with **Confirm delete** in the row, and the row goes
  only after the list is fetched again. `409 ROLE_IN_USE` shows in the row: users still hold the role.
- **System roles** (`SUPER_ADMIN`) show a lock icon and only **View**: no Delete button at all, rather than one that
  would be refused.
- **New role.** Zod checks `UPPER_SNAKE_CASE` before sending; the server still decides. `409 DUPLICATE_ROLE_NAME` and
  `409 ROLE_NAME_RESERVED` (the name already has gateway rules) show on the name field.

### 3.2 Role detail (`/roles/:id`)

A role has one tab, **Access**. One tick per screen shows the screen in the sidebar **and** allows the API calls the screen needs, so
there are no API paths to type and no second tab
([cce-admin-service architecture-overview.md §3.6](../../cce-admin-service/docs/architecture-overview.md#36-screens-one-tick-for-the-menu-and-its-data)).

```
┌─ Admin (ADMIN) ────────────────────────────────────────────────────────────┐
│ Access                                                                     │
│ One tick per screen. It shows the screen in the sidebar and allows         │
│ everything the screen needs, so there are no API rows to check.            │
│ ⚠ Data access is not in step with this role's screens.      [Repair]       │
│                                                                            │
│ INSIGHTS                                                                   │
│   ☑ Dashboard                                          ● Allowed           │
│   ☑ Facilities                                         ● Allowed           │
│   ☑ Compliance   includes the protocol detail page     ◐ Partly allowed    │
│   ☐ Patients     list and detail                       ○ Not allowed       │
│   ☐ Practitioners   no menu: data only                 ○ Not allowed       │
│   ☐ Exports         no menu: data only · download needs a separate fix     │
│ ADMIN CONSOLE                                                              │
│   🔒 Users   Super Admin only: cannot be given to this role                │
│   🔒 Roles   Super Admin only: cannot be given to this role                │
│   ☑ Protocols   ☑ View  ☐ Upload  ☐ Retire  ☐ Reindex                      │
│                                                                            │
│ OTHER API RULES   (kept as they are)                                       │
│   GET  /v1/insights/facilities/**                              [Remove]    │
│                                                                            │
│ [Save] [Cancel]   Changes: + Patients, + Upload.                     │
│ Changes reach users within about 5 minutes: menus when their sign-in       │
│ renews or they come back to the browser tab, and data access when the      │
│ gateway reloads its rules.                                                 │
└──────────────────────────────────────────────────────────────────────────┘
```

- **The screens.** The console keeps its own list of screens (`lib/screenCatalog.ts`: key, label, group, whether it has a menu, its
  actions), with the same keys as the service ([cce-admin-service api-reference.md, Screens](../../cce-admin-service/docs/api-reference.md#screens)).
  They are grouped under **Insights** and **Admin console**. The ticks come from `GET /roles/:id/access`.
- **A tick means both.** There is no separate menu switch and no "menu on" chip. The three screens with no menu (Practitioners,
  Intelligence, Exports) say "no menu: data only"; ticking one allows its data only.
- **Status column.** *Allowed* when the screen is ticked and all its rows exist; *Not allowed* when unticked; *Partly allowed* when the
  screen is ticked but some rows are missing (a role made before screens existed, or after a failure). Nothing changes until Save.
- **Users and Roles** are locked and never tickable: only `SUPER_ADMIN` holds them.
- **Protocols** has **View**, **Upload**, **Retire** and **Reindex**. View is the tab; ticking an action ticks Protocols, and unticking
  Protocols clears the actions. There is no Delete: a protocol is retired.
- **Other API rules** lists the role's rules that no screen generated (typed by hand, or older than screens): method and path, read-only,
  each with **Remove**. They are kept on save unless removed. Removing one sends it in `removeRules`.
- **Summary under Save.** *Changes:* lists the screens ticked and unticked, and *− N other API rules* when rules are queued for removal. The
  console does not count the API rows a screen adds: the service generates them, and the saved answer shows the result.
- **Save** is enabled only when something differs from what was loaded, and always sends the **complete** set of screens
  (`PUT /roles/:id/access` with `{ "screenKeys": [...], "removeRules": [...] }`). On success the page shows the server's answer. A
  refusal (`409 ROLE_IN_USE`, `409 ADMIN_MENU_SUPER_ADMIN_ONLY`, `404 SCREEN_NOT_FOUND`, `502 KEYCLOAK_ERROR`) shows under the list and
  keeps the unsaved ticks; after a `502` nothing was changed.
- **Out of step.** The banner shows when the service reports `outOfStep`: the role's rows do not match its screens (after a rare double
  failure, or a hand edit). **Repair** saves the role's current screens again, which rewrites its generated rows.
- **A system role** (`SUPER_ADMIN`) shows every screen ticked and locked, with a note that it holds everything: no Save, no Remove.
- **Footer note.** It says what holds on the slowest gateway: changes reach users within about 5 minutes (menus when their sign-in renews
  or they come back to the browser tab; data access when the gateway reloads its rules).

## 4. Protocols

```
┌─ Protocols ───────────────────────────────────────────── [+ Upload protocol] ─┐
│ URL                                          Version  Status    Loaded at      │
│ http://openphc.org/fhir/PlanDefinition/anc   1.0.0    ACTIVE    2026-11-25     │
│ http://openphc.org/fhir/PlanDefinition/emr   2.1.0    RETIRED   2026-10-02     │
│                                                            [Previous] [Next]   │
└────────────────────────────────────────────────────────────────────────────────┘
```

These screens call `cce-protocol-service` **through the gateway** at `/v1/protocol/protocol-definitions`, with the
user's token. No admin-service endpoint sits in between.

- **List** (`/protocols`): URL, version, status and loaded-at, paged by the server, newest first. Each row opens the
  detail screen.
- **Detail** (`/protocols/:id`): URL, version, status, loaded-at and canonical, and the stored definition as read-only
  JSON with a Copy button. **Retire** asks first, in place: it stops matching new events at once; patients already
  enrolled are not affected; it can't be undone from the console. A retired protocol shows RETIRED and offers no
  Retire. There is no delete.
- **Upload** (`/protocols/new`): pick a `.json` file or paste the text; a file over 5 MB is refused without reading
  it. Before anything is sent, the browser checks that it is valid JSON, that `resourceType` is `PlanDefinition`, and
  that `url` and `version` are present. A preview shows the URL, version and number of actions. **Upload** sends
  `{ "planDefinitionJson": "<the resource as a string>" }`.
- **Answers**, decided by HTTP status:

  | Answer | Message |
  |---|---|
  | `400` or `422` from the protocol service | The protocol service's own reason |
  | `400` for a `(url, version)` already loaded (the service answers `400`, not `409`) | This version is already loaded: change the version in the file, or retire the old one |
  | `403` with the gateway's JSON body | Your role isn't allowed to do this |
  | Empty `403` | The gateway blocked the request; the console's address is probably missing from its allowed origins |
  | Any `5xx` or a network failure | Protocol service unavailable, nothing was uploaded or changed (with Retry on the list and detail) |

  After an upload or retire the list is fetched again. A successful upload shows "Uploaded <url> <version>. It is ACTIVE and matching new events."
- **Buttons follow the role.** **Upload**, **Retire** and **Reindex** show only to a role that holds the action: the console reads the
  keys `admin-protocols:upload`, `:retire` and `:reindex` from the token's `cce_admin_menus`. A token that has `admin-protocols` but not
  `admin-protocols:view` belongs to a role saved before actions existed; the console then shows all three, and the gateway still
  refuses what the role has no rule for.
- **Reindex** (`POST /v1/protocol/protocol-definitions/{id}/rebuild-index`, on the detail page) rebuilds the lookup the protocol service
  uses to match events to this protocol. It is a repair action, used rarely; it asks first and shows the service's answer.
- **Who can use it.** For any role other than `SUPER_ADMIN`, a `SUPER_ADMIN` ticks **Protocols** and the actions the role needs on its Access
  tab: that one tick gives the tab and the exact protocol rules. See
  [cce-admin-service architecture-overview.md §7](../../cce-admin-service/docs/architecture-overview.md#7-protocol-management).
- The protocol service does not record who uploaded or retired a protocol.

## 5. Rules for every screen

- **`403` is shown inline**, on the screen that made the call, never as a global "access denied" page.
- **No optimistic updates.** Every button shows a pending state and waits for the server.
- **`502 KEYCLOAK_ERROR`** always shows the shared `KeycloakErrorNotice` and keeps what was entered.
- **Nothing that would be refused is offered.** System accounts and system roles show read-only screens instead of
  buttons that fail.
