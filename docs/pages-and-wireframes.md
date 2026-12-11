# Pages and Wireframes — Admin UI

What each screen of the admin console shows and does. The wireframes are structural sketches, not pixel designs. The
endpoints behind each screen are in
[cce-admin-service api-reference.md](../../cce-admin-service/docs/api-reference.md).

## Contents

- [1. Sidebar and landing](#1-sidebar-and-landing)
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
- **Landing.** After sign-in a user lands on their first allowed tab. A URL for a tab they don't have redirects there too.
- **No tabs.** A user whose token holds no tab sees "No access to the admin console" with a Sign out button.
- **When a change shows.** A tab added to or removed from a user's role shows at their next token renewal: straight away
  when they come back to the browser tab, or when they sign in again. No reload is needed.
- Hiding a tab is convenience, not security: the server still refuses calls the user may not make.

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
│                                                    [Edit] [Delete]   │
├─ New role ───────────────────────────────────────────────────────────┤
│ Name *          [UPPER_SNAKE_CASE]  "The name is permanent"          │
│ Display name *  [___________]                                        │
│ Description     [___________]                                        │
└──────────────────────────────────────────────────────────────────────┘
```

- **Menus column.** Each role's menus as chips: labels from the console's list of menus (`lib/menuCatalog.ts`), from
  the `menuKeys` of each role in the one `GET /roles` call (no call per row). Insights
  menus and admin tabs differ by colour and tooltip. A role with none says "No menus"; a role the service sent without
  `menuKeys` shows a dash. Saving a role's menus refreshes the list.
- **Edit** opens the role's screen. **Delete** asks "Delete NAME?" with **Confirm delete** in the row, and the row goes
  only after the list is fetched again. `409 ROLE_IN_USE` shows in the row: users still hold the role.
- **System roles** (`SUPER_ADMIN`) show a lock icon and only **View**: no Delete button at all, rather than one that
  would be refused.
- **New role.** Zod checks `UPPER_SNAKE_CASE` before sending; the server still decides. `409 DUPLICATE_ROLE_NAME` and
  `409 ROLE_NAME_RESERVED` (the name already has gateway rules) show on the name field.

### 3.2 Role detail (`/roles/:id`)

```
┌─ Facility Administrator (FACILITY_ADMIN) ──────────────────────────────┐
│ [ Menus ]  [ Permissions ]                                             │
├────────────────────────────────────────────────────────────────────────┤
│ Menus tab:                                                             │
│  Admin console                                                         │
│   ☐ Users      (greyed: SUPER_ADMIN only)                              │
│   ☐ Roles      (greyed: SUPER_ADMIN only)                              │
│   ☑ Protocols                                                          │
│  Insights                                                              │
│   ☑ Dashboard  ☑ Compliance  ☐ Ingestion …                             │
│  [Save]  Users see a change in their menus when their sign-in is next  │
│          renewed, …                                                    │
├────────────────────────────────────────────────────────────────────────┤
│ Permissions tab:                                                       │
│  Method  URI pattern                  Category     Description         │
│  GET     /v1/insights/compliance/**   COMPLIANCE   …          [Remove] │
│  [+ Add permission row]                                                │
│  [Save]  Permissions saved.                                            │
└────────────────────────────────────────────────────────────────────────┘
```

**Two tabs, two separate saves.** Menus decide what a user sees; permissions decide what the gateway lets them call.
Saving one never touches the other
([cce-admin-service architecture-overview.md §10.1](../../cce-admin-service/docs/architecture-overview.md#101-menus-and-permissions-are-set-separately)).

**Menus tab**

- A checklist of every menu in the console's list (`lib/menuCatalog.ts`), grouped under **Admin console** and **Insights**, ticked from the role's
  menu keys (`GET /roles/:id/menus`).
- **Users** and **Roles** are greyed out for every role except `SUPER_ADMIN`, because every call behind them is
  `SUPER_ADMIN`-only. **Protocols** and the Insights menus can be given to any role.
- On **`SUPER_ADMIN`** every entry is ticked and locked, with a note saying so: that role sees everything. Its Menus tab
  has no Save button, and its row on the Roles list says **View**.
- Save is enabled only when the ticks differ from what was loaded, and always sends the **complete** set:
  `PUT /roles/:id/menus` with `{ "menuKeys": [...] }`. A refusal (`409` menu rules, `404 MENU_NOT_FOUND`,
  `502 KEYCLOAK_ERROR`) shows under the list and keeps the unsaved ticks.
- Next to Save: *"Users see a change in their menus when their sign-in is next renewed, straight away when they come
  back to the browser tab, or when they sign in again."* Menus travel in the login token, so a change reaches a user at
  their next token renewal, not on their next click.

**Permissions tab**

- Editable rows: method (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`), URI pattern (starts with `/`, no spaces), category,
  description, with add and remove. A bad pattern or a repeated method and pattern shows next to the row and nothing is
  sent.
- Save is enabled only when the rows differ from what was loaded, and always sends the **complete** set
  (`PUT /roles/:id/permissions`). On success it shows **Permissions saved.** and the rows are replaced by the server's
  answer.
- A **system role** shows its rules read-only with a lock note: no inputs, Add or Save.
- `409 ROLE_IN_USE` (emptying the rules of a role that users still hold) shows inline. A `502 KEYCLOAK_ERROR` shows the
  shared notice; nothing was saved and the rows stay.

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
- **Who can use it.** The Protocols tab appears for a role that holds it; the calls work only if the role also has
  gateway rules for them. `SUPER_ADMIN` has both. For any other role, a `SUPER_ADMIN` ticks Protocols on its Menus tab
  and adds two rules on its Permissions tab: `GET` and `POST /v1/protocol/protocol-definitions/**`. See
  [cce-admin-service architecture-overview.md §7](../../cce-admin-service/docs/architecture-overview.md#7-protocol-management).
- The protocol service does not record who uploaded or retired a protocol.

## 5. Rules for every screen

- **`403` is shown inline**, on the screen that made the call, never as a global "access denied" page.
- **No optimistic updates.** Every button shows a pending state and waits for the server.
- **`502 KEYCLOAK_ERROR`** always shows the shared `KeycloakErrorNotice` and keeps what was entered.
- **Nothing that would be refused is offered.** System accounts and system roles show read-only screens instead of
  buttons that fail.
