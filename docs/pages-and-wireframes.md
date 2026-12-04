# Pages & Wireframes — Admin UI

Textual wireframes for the six screens in F-10…F-15 of `CCE_Admin_Module_PRD.pdf`. No visual mockups
exist yet — these are structural descriptions to build against, not pixel specs. Flag anything that
needs an actual design pass rather than guessing at layout.

---

## `/` — Home (improve/home-dashboard)

The page everyone lands on after sign-in. It answers three questions: what state the console is in, what needs attention,
and what changed recently. It only reads; every action happens on the page a link leads to.

```
Home                                                          updated 10:15 [Refresh]
The state of the console, what needs attention, and what changed recently

OVERVIEW
┌──────────────────────────┬──────────────────────────┬──────────────────────────────┐
│ [users]                  │ [shield]                 │ [document]                   │
│ Users (i)                │ Roles (i)                │ Protocols (i)                │
│ 42                       │ 6                        │ 7                            │
│ 38 active · 4 inactive   │ console roles            │ 5 active · 2 retired         │
│ ┌──────────────────────┐ │ ┌──────────────────────┐ │ ┌──────────────────────────┐ │
│ │ ⚠ Needs attention    │ │ │ ⚠ Can't open the     │ │ │ ⚠ 2 active versions of   │ │
│ │   2 invite expired   │ │ │   console            │ │ │   one protocol           │ │
│ │   1 email not        │ │ │   DATA_OPS           │ │ │   …/PlanDefinition/anc   │ │
│ │     verified         │ │ │   Their users are    │ │ │   1.0.0, 1.1.0           │ │
│ │   Select a line …    │ │ │   refused at sign-in…│ │ │   Patients are enrolled  │ │
│ │                      │ │ └──────────────────────┘ │ │   on each. Retire the …  │ │
│ │                      │ │ ┌──────────────────────┐ │ │                          │ │
│ │                      │ │ │ ⓘ No members         │ │ │                          │ │
│ │                      │ │ │   L2_SUPPORT         │ │ │                          │ │
│ └──────────────────────┘ │ └──────────────────────┘ │ └──────────────────────────┘ │
└──────────────────────────┴──────────────────────────┴──────────────────────────────┘

ACTIVITY
┌─ Recent changes ──────────────────────────────────────────────────────────────────┐
│ ⚠ 1 failed change in the last 30 days                                    [Show]  │
│ ACTION                APPLIES TO          CHANGED BY   DATE & TIME                │
│ Changed user's roles  mira.live           testadmin    04 Dec 2026, 09:58         │
│                                                        17 minutes ago             │
│ Created role          DATA_OPS            testadmin    03 Dec 2026, 10:00         │
│                                                        yesterday                  │
└───────────────────────────────────────────────────────────────────────────────────┘
```

**Look.** Home follows the Insights console's Dashboard so the two read as one product: a page header with a one-line
description, small uppercase section labels (*Overview*, *Activity*), and one rounded card of tiles split by
hairlines. Each tile has a tinted icon chip, a title with an ⓘ right beside it (not in the card's corner) whose tooltip says
how the figure is worked out, a big number (itself the link to the page that lists it) and one context line; warnings sit under the context in an amber box. A tile that is still
loading shows a dash, and a protocol manager's Overview has just the Protocols tile. Recent changes is a card with a header
bar.

- **Who sees what.** Home is not a tab from the token: it is shown to everyone who has at least one admin tab (a person
  with none still gets "No access to the admin console"). Its cards follow the person's tabs:

  | Card | Shown when the token holds | Data |
  |---|---|---|
  | Users, Roles, Recent changes | `admin-users` (only `SUPER_ADMIN` can hold it) | `GET /admin/v1/dashboard`, one call |
  | Protocols | `admin-protocols` | `cce-protocol-service` through the gateway, as on the Protocols tab |

  So a `SUPER_ADMIN` sees every card, and a protocol manager sees only the Protocols card. The endpoint and every field:
  [cce-admin-service api-reference.md § Home dashboard](../../cce-admin-service/docs/api-reference.md#home-dashboard).
- **Notices look the same everywhere.** Every note under a tile is one component: an icon and a bold title, then one line per
  item (each a link), then a small hint saying what it means or what to do. An **amber ⚠** note is something to act on
  (Needs attention, Can't open the console, N active versions of one protocol, and the failed-changes bar in Activity share its
  colours); a **grey ⓘ** note is only good to know (No members). Warnings come before notes, so the first box starts at the same
  height in every tile, and the last box in a tile grows to the tile's bottom so the boxes end level. A long URL wraps after a "/",
  never inside a word. Small grey remarks that aren't notices (the 1000 cap, "counts cover the newest 200") sit right under the
  count line.
- **Users.** Total (the big number), active and inactive (the context line), and one line per `attention` state that is not zero (same labels as the Users list:
  Invitation pending, Invite expired, Password reset pending, Email not verified). Each number links to the Users list
  already filtered: `/users?status=INACTIVE`, `/users?attention=INVITE_EXPIRED`, … When `people.capped` is true the total
  reads "1000+" with a note that the counts cover the first 1000 users Keycloak returned.
- **Roles.** The number of console roles; roles nobody holds (informational, each links to `/roles/:id`); and, as a
  warning, roles that **can't open the console**: they hold an admin tab but no gateway rule for `GET /admin/v1/me`, so their
  users see a tab and are then refused. Each links to the role's Permissions tab (`/roles/:id/permissions`); the hint reads
  "Their users are refused at sign-in. Add `GET /admin/v1/me` on the role's Permissions tab." The warning comes first and the
  "No members" note under it.
- **Protocols.** Reads the list once (`page=0&size=200`, newest first). The big number is the total the protocol service reports; under it, **N active · N retired** (the status names the Protocols tab uses), counted over what was read. A protocol **URL with
  more than one ACTIVE version** is a warning (patients are enrolled on both); each version links to its detail page, where
  it can be retired. With more than 200 protocols the counts say they cover the newest 200 of the total. If the protocol
  service can't be reached, only this card says "Protocol service unavailable" with a Retry; a gateway `403` says the role
  may not read protocols. The messages are the same as on the Protocols tab (`lib/protocolErrors.ts`).
- **No system-checks row.** Home does not show the database, email-server or brute-force checks. `GET /dashboard` still returns
  `checks`, but Home reads only `checks.database`, to word "the database can't be read" in the Roles tile and Recent changes.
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
- **Partial data.** When the database could not be read, Recent changes and the "can't open the console" check say they
  couldn't be loaded; the other cards still show.
- **Errors.** `502 KEYCLOAK_SYNC_FAILED` shows one banner across the admin cards: "Keycloak can't be reached — users and
  roles can't be shown right now"; the Protocols card still loads on its own. A `403` shows inline in the card area (F-04).
  Any other error: "Couldn't load the summary" with Retry.
- **Freshness.** Loaded when Home opens; **Refresh** reloads both the summary and the protocols. No automatic refresh.
  "updated HH:MM" is the summary's `generatedAt`. Uploading or retiring a protocol elsewhere in the console refreshes the
  Protocols card the next time Home is shown (they share the protocols query).
- **Loading.** Each card shows its own placeholder until its data arrives; one slow source never blanks the others.

## `/users` — Users List (F-10)

> **Users and Keycloak** (cce-admin-service's Keycloak-users change): the Users list replaces the **Last login** column with an **Attention** column, worked out from Keycloak by the admin service: **Invitation pending** (no password set yet, invite inside its 72 h window), **Invite expired**, **Password reset pending** (a reset email was sent and no new password chosen yet) and **Email not verified**, each with a one-click resend ("Resend invite" / "Resend reset" / "Resend verification" — the same reset endpoint). The detail page shows the same badge and, for an invitation, words the action "Resend invitation". Facility scope is stored as a Keycloak attribute (and on the access token). Permission changes apply after a gateway restart (gateway-service loads them at startup). People exist only in Keycloak, so a user's `id` is their Keycloak id, anyone created directly in Keycloak simply appears in the list (no import), and a system account is marked by the Keycloak attribute `cce_system`. The UI needed no code change for this. See `cce-admin-service/docs/design-keycloak-users.md`.

```
┌─ Users ──────────────────────────────────────────────── [+ New User] ─┐
│ [Search...] [Status ▾] [Role ▾] [Facility ▾]                          │
├─────────────────────────────────────────────────────────────────────┤
│ Username   Email            Status    Roles         Facility  Last   │
│                                                                Login  │
│ jdoe       jdoe@moh.rw       ACTIVE    FACILITY_ADMIN  Kigali  2d ago │
│ asmith  ⚠ asmith@moh.rw      ACTIVE    FACILITY_ADMIN  Huye    —      │
│ ...                                                [view][edit][⋯]   │
├─────────────────────────────────────────────────────────────────────┤
│                                              ◂ 1 2 3 … ▸  20/page ▾  │
└─────────────────────────────────────────────────────────────────────┘
```

- **Row actions are deliberately light.** The name links to the detail page (`/users/:id`), where every action
  lives. The one thing surfaced on the list is **Resend invite** on a "needs attention" row (same
  `POST /users/:id/reset-password` as the detail page; shows "Invitation sent" or the error inline).
  Activate/deactivate and role changes are *not* on the list — they need the detail page's room for confirms
  and errors. The wireframe's `[view][edit][⋯]` column is therefore just the name link.
- Filters (`status`, `role`, `facility`, `attention`, `q`) map directly to `GET /users` query params — server-side,
  not client-filtered. They are applied with an **Apply** button (and cleared with **Reset**), not live
  on every keystroke, so typing a search doesn't fire a request per character. `q` matches name,
  username or email, case-insensitively.
- **Attention filter** (improve/home-dashboard): *Any*, *Invitation pending*, *Invite expired*, *Password reset pending*,
  *Email not verified* → `attention=INVITE_PENDING` / `INVITE_EXPIRED` / `RESET_PENDING` / `EMAIL_UNVERIFIED`.
- **Filters live in the address** (improve/home-dashboard): the page reads `status`, `roleId`, `facilityScope`, `attention`
  and `q` from the URL when it opens, so Home's links (`/users?attention=INVITE_EXPIRED`) land on a filtered list. Apply and
  Reset write the filters back to the URL, so the address always matches what is shown and Back works.
- Row actions: **view** (→ `/users/:id`), **edit** (→ `/users/:id`), **activate/deactivate**
  (`PATCH /users/:id/status`, confirm dialog), **reset password**
  (`POST /users/:id/reset-password`, confirm dialog — "an email will be sent, no password shown
  here").
- **"Needs attention" indicator** (the `⚠ asmith` row above; since improve/keycloak-users it is the **Attention** column — see the
  note at the top of this page): shown for an enabled person who cannot sign in yet or whose email is unverified. The admin service
  works it out from Keycloak and returns it as the `attention` field (`INVITE_PENDING`, `INVITE_EXPIRED`, `RESET_PENDING`,
  `EMAIL_UNVERIFIED`; empty when nothing needs attention). Clicking it (or the row's reset action) resends the same invite email — same
  `POST /users/:id/reset-password` call every other row has, just surfaced more prominently here since it's actionable rather than routine
  ([cce-admin-service api-reference.md § reset-password](../../cce-admin-service/docs/api-reference.md)). A "never logged in" signal no
  longer exists: Keycloak, not the console, owns sign-ins, and the console records no last-login time.
- Pagination is server-side (the `pagination` envelope block): fixed page size 20 with **Previous / Next**
  and a "Showing 21–25 of 25" range — no page-size dropdown or page numbers yet. The previous page's
  rows stay on screen while the next one loads. Newest users first.

## `/users/new`, `/users/:id` — User Create/Edit (F-11) — create ships in Milestone 5, edit in Milestone 6

```
┌─ New User ───────────────────────────────────────┐
│ Username *      [___________]                    │
│ Email *         [___________]                    │
│ First name      [___________]                    │
│ Last name       [___________]                    │
│ Facility scope  [___________]  (free text — not  │
│                                  validated against│
│                                  a facility list   │
│                                  this release)     │
│ Roles *         [ ] FACILITY_ADMIN                │
│                 [ ] SUPER_ADMIN                   │
│                                                    │
│              [Cancel]   [Create User →]           │
└───────────────────────────────────────────────────┘
```

- **Server outcomes land on the field they're about**, even when client-side validation passed:
  `409 EMAIL_IN_USE` on Email, `409 USERNAME_IN_USE` on Username, `409 ROLE_NOT_SYNCED` under Roles
  ("Role(s) not in Keycloak yet: X — open the role's Permissions tab and Save or Re-sync first").
  `502 KEYCLOAK_SYNC_FAILED` shows the shared `SyncFailedNotice` in its **"nothing was saved"** wording
  (the whole creation was rolled back, so there is no Re-sync — just submit again; what was typed is kept).
- Roles may be left empty (the server allows a user with no roles); the wireframe's `*` is not enforced.
- **Only Username and Email are required** — like Keycloak, which requires only a username (the email stays required because the invitation and
  every password reset is an email). First and last name are optional: a blank one is saved as "not set", and anywhere the person is named on
  screen (Users list, detail heading, the "Deactivate …?" prompt, the "User created" message) the console falls back to their **username**
  (`lib/userName.ts`). On the Users list the username line under the name is shown only when there is a name to sit above it. Clearing a name in
  the Profile section and saving clears it in Keycloak.
- **Create posts once** — no separate "sync" step shown to the user; `POST /users` does Keycloak
  provisioning, role assignment, the local insert, and triggers the invite email automatically,
  server-side, in one call (F-11). The submit button shows a pending state (no optimistic nav) until
  the `201` or an error returns.
- **After `201`** the page is replaced by a "User created" confirmation (name, email, roles, "invitation
  email sent — link valid 72 hours") with **Back to users** and **Create another**. There is no user
  detail page to navigate to until Milestone 6.
- **`201` with a `warnings` entry** (the invite email failed to send, but the user was created
  successfully) — the same confirmation, plus an amber banner with the warning text, not a blocking
  error. The "needs attention" indicator on the Users list
  catches this too if the banner is missed, so this isn't the only safety net.
- **Detail page (Milestone 6)** — `/users/:id` shows the user's name, username, email and status, then
  four independent sections, each a `<section>` with its own button, pending state and error surface:
  **Profile** (first/last name, email, facility; username shown as permanent; Save disabled until changed; a hint
  appears while the email is being changed — it is marked unverified, they must sign in again), **Roles**
  (checklist, sends the complete set, Save disabled until the set changes), **Status** (Deactivate/Reactivate
  with an explicit in-place confirm; **no Deactivate button on your own account**), **Password & invitation**
  ("Resend invitation" for a never-signed-in user, "Send password reset email" otherwise; confirm first; unavailable
  with the reason for an inactive user). Server refusals appear in the section they belong to —
  `LAST_SUPER_ADMIN`, `ROLE_NOT_SYNCED`, `EMAIL_IN_USE` — and a `502` shows the shared "nothing was saved" notice
  with the entered values kept.
- **System accounts are read-only.** For a user with `isSystem` (the bootstrap admin) the detail page shows a
  "System account" note, a **System** badge (also on the Users list), read-only profile fields, disabled role
  checkboxes and no Save buttons, and the Status section says system accounts can't be deactivated. Only
  **Password & invitation** stays active (reset is the recovery path). The server enforces the same rule
  (`409 SYSTEM_USER_IMMUTABLE`); the UI just doesn't offer what would be refused.
- **Edit** is three separate actions sharing one page, not one combined "save": `PUT /users/:id`
  (profile fields), `PUT /users/:id/roles` (full replacement set), `PATCH /users/:id/status`
  (activate/deactivate), `POST /users/:id/reset-password` — each its own button, each its own pending
  state and error surface (F-11). Don't collapse these into a single "Save" that calls four
  endpoints silently; a partial failure (e.g. roles saved, status patch failed) needs to be visible
  per-action.
- A `502 KEYCLOAK_SYNC_FAILED` on create shows the shared sync-failure component
  (architecture-overview.md §4), not a generic toast — and does **not** clear the form, so the admin
  doesn't lose their input while deciding whether to retry.

## `/roles` — Roles List (F-12)

```
┌─ Roles ────────────────────────────────────── [+ New Role] ─────────┐
│ Name              Display Name            Menus                     │
│ 🔒 SUPER_ADMIN     Super Administrator      Dashboard … Users  [View]  │
│    FACILITY_ADMIN  Facility Administrator   Dashboard Facilities [Edit] │
├─ + New Role (inline form) ───────────────────────────────────────────┤
│ Name *  [UPPER_SNAKE_CASE___]  ⚠ "Name is permanent — cannot be      │
│                                   renamed after creation"            │
│ Display name * [___________]                                        │
│ Description     [___________]                                       │
└───────────────────────────────────────────────────────────────────┘
```

- The **Menus** column shows the pages each role holds as chips (labels from `GET /menus`, one `GET /roles/:id/menus` per row, the
  same query as the role's Menus tab). Insights pages and admin console tabs differ by colour and tooltip; a role with none says
  "No menus", and a row whose menus could not be loaded shows a dash. The pages are fixed in code, so there is no separate
  Menus screen: menus are read here and changed on the role's Menus tab.
- Each non-system row has an **Edit** link (to the role's page: Menus and Permissions tabs) and a **Delete** button; Delete asks for an explicit
  "Delete NAME? [Confirm delete] [Cancel]" in the row (no optimistic removal — the row disappears on
  the next real refetch). `409 ROLE_IN_USE` shows inline in that row ("users still hold this role").
- `is_system` roles (`SUPER_ADMIN`) show a lock icon; their row has only **View** (the role's page is read-only for a system role) — no delete/rename
  action, not just a disabled one — the UI shouldn't let an admin discover `409 SYSTEM_ROLE_IMMUTABLE` by clicking
  something that visibly can't work.
- A name that already exists as a gateway permission set (e.g. `COMPLIANCE_READ`) is refused by the server
  with `409 ROLE_NAME_RESERVED`, shown inline on the name field.
- Client-side Zod validates `UPPER_SNAKE_CASE` on the name field before submit, but the server is
  still the authority — a `409 DUPLICATE_ROLE_NAME` renders inline even if the client-side check
  passed (two admins racing to create the same name).

## `/roles/:id` — Role Detail (F-13, F-14)

```
┌─ Facility Administrator (FACILITY_ADMIN) ─────────────────────────┐
│ [ Menus ]  [ Permissions ]                                        │
├────────────────────────────────────────────────────────────────────┤
│ Menus tab:                                                        │
│  ☑ Dashboard                                                      │
│  ☑ Compliance                                                      │
│  ☐ Ingestion                                                       │
│  [Save] (disabled: no Δ)  People see a change in their menus      │
│                           within about 5 minutes …                │
├────────────────────────────────────────────────────────────────────┤
│ Permissions tab:                                                   │
│  Method  URI Pattern                  Category     Description    │
│  GET     /v1/insights/compliance/**   COMPLIANCE   ...    [edit]  │
│  [+ Add permission row]                                           │
│  Status: ✓ synced          [Save]  [Re-sync]                      │
└────────────────────────────────────────────────────────────────────┘
```

- The menu checklist lists every page a role can be given, grouped under **Insights** and **Admin console**, and is
  editable on system roles too — except that the admin tabs follow the rules described under "Role-aware sidebar" below
  (greyed out / locked).
- **Two independent tabs, two independent saves** — this is the UI expression of the "two axes"
  design in the backend (menus = soft/cosmetic control, permissions = hard/security control). Saving
  Menus never touches Permissions and vice versa.
- Menus tab: flat checkbox list from `GET /menus` (the fixed list of pages), ticks from the role's **menu keys**
  (`GET /roles/:id/menus` → `{ "menuKeys": ["dashboard", …] }`) (simplified from the PRD's NAV/DETAIL tree — see
  [cce-admin-service data dictionary §1.3](../../cce-admin-service/docs/data-dictionary.md#13-menus--console-screen-catalog)).
  The admin service keeps a role's pages in Keycloak: each page is a menu role (`menu-<key>`) inside the role.
- **Save is disabled until the set actually changes** — diffed against the last-fetched state, not a
  dirty flag on individual checkboxes (F-13/F-14 milestone note). The payload sent on save is always
  the **complete** set of keys, never a partial diff: `PUT /roles/:id/menus` with `{ "menuKeys": [...] }`. A refusal
  (`409` menu rules, `404 MENU_NOT_FOUND`, `502 KEYCLOAK_SYNC_FAILED`) shows its message under the list and keeps the
  unsaved ticks; a `403` shows inline.
- **When a change shows.** Next to Save a short note says: *"People see a change in their menus within about 5
  minutes, when their sign-in is next renewed, or as soon as they sign in again."* Both consoles read a person's menus
  from their login token, so a change reaches them at their next token renewal, not on the next click.
- Permissions tab (`/roles/:id/permissions`): editable rows — method (GET/POST/PUT/PATCH/DELETE select),
  URI pattern (must start with `/`, no spaces), category, description — with add/remove. Client-side
  validation (pattern, duplicate method+pattern) shows next to the row and sends nothing. Save is disabled
  until the rows differ from what was fetched and always sends the **complete** set. A **system role**
  (e.g. `SUPER_ADMIN`) shows its rows read-only with a lock note — no inputs, Add or Save. `409 ROLE_IN_USE`
  (emptying a role users still hold) shows inline.
- The sync status line reflects only the last Save/Re-sync **in this browser session** — nothing is stored,
  and gateway can't say whether a role exists in Keycloak:
  **✓ Synced** (last Save/Re-sync succeeded) · **Sync failed** (the shared notice + Re-sync button; the rows
  *are* saved, the tab reloads them from the server) · **Sync status unknown** on first load, with a
  Re-sync link.
- The failed state is the shared `SyncFailedNotice` (architecture-overview.md §4) with a manual **Re-sync**
  button (`POST /roles/:id/sync`) — the same component the create-user flow reuses (F-05).

## Menus have no screen of their own (F-15, removed)

F-15 was a read-only **Menus** tab listing the pages each console can show. It was removed: the list (keys, labels, paths,
icons and order) is fixed in the consoles' code and changes only with a release, so a screen for it added nothing. What an
admin needs is *which role has which pages*, and that is on the **Roles** list (the Menus column, above) and, to change it, on
the role's **Menus tab**. `GET /menus` still exists: the role's Menus tab and the Roles list read the labels from it. An old
`/menus` bookmark lands on Home.

The page keys and their Keycloak roles are unchanged (`menu-<key>` on `cce-insights-ui` for Insights pages, on `cce-admin-ui` for
the admin tabs), except that `admin-menus` no longer exists.

---

## Cross-cutting notes

- Every list/detail screen above shows a **403 inline, on the screen that made the call** (F-04) —
  not a global "access denied" page — since a role might see the Roles tab in the sidebar but lack the
  permission for a specific action on it.
- No screen in this console implements optimistic UI (F-06, PRD §2 Out of scope) — every button shows
  a pending state and waits for the server.

---

## Role-aware sidebar (Milestone 7; from the login token since improve/keycloak-menus phase 4)

- **Sidebar from the login token.** The console keeps a fixed list of its tabs — **Users**, **Roles**,
  **Protocols**, in that order, each with its icon (`UsersIcon`, `ShieldCheckIcon`, `DocumentTextIcon`) —
  and shows the ones the person's token holds. Keycloak puts them there as the client roles `menu-admin-users`,
  `menu-admin-roles`, `menu-admin-protocols` on `cce-admin-ui` (the roles a person's console roles
  contain). A `SUPER_ADMIN` sees all three; anyone else only the tabs their roles carry. The order is always the fixed one,
  whatever order the token lists them in, and a key this build has no tab for is ignored. No call to the admin service:
  the sidebar works even when the admin service is down. Each link's accessible name is just its label.
- **Landing.** After sign-in a user lands on **Home** (`/`, improve/home-dashboard), shown first in the sidebar above the
  tabs. Before Home existed they landed on their first allowed tab.
- **Route guards.** A URL the user has no tab for redirects to Home. A user with no admin tabs
  at all sees a plain "No access to the admin console" screen (with its own Sign out button), not Home.
- **When a change shows.** A tab added to or taken from someone's role shows at their next token renewal: within about
  5 minutes, straight away when they come back to the browser tab (the console renews the token then, at most every
  30 s), or when they sign in again. No reload is needed; someone on a tab they just lost is moved to their first
  allowed tab.
- A link a user can't use is not shown; the server still refuses the call, so hiding is convenience, not security.
- **Role Detail → Menus tab** groups the catalog under **Insights** and **Admin console**:

```
Admin console
  ☐ Users      (greyed — SUPER_ADMIN only)      for every role except SUPER_ADMIN
  ☐ Roles      (greyed — SUPER_ADMIN only)
  ☐ Protocols                                   can be ticked for any role
Insights
  ☑ Dashboard  ☑ Facilities  ☐ Compliance ...
```

  On the **`SUPER_ADMIN`** role **every** entry — the three admin tabs and all the insights menus — is ticked and
  **locked** (Milestone 9 follow-up): that role sees everything, so nothing can be unticked, and a note says so. The
  server enforces the rules (`409 ADMIN_MENU_REQUIRED` / `SUPER_ADMIN_MENU_REQUIRED` / `ADMIN_MENU_SUPER_ADMIN_ONLY`,
  shown inline if it ever refuses a save); the greying-out just avoids offering what would be refused. A locked entry
  is always sent ticked. Every other role keeps editable insights menus. Because nothing on `SUPER_ADMIN` can change, its
  Menus tab has no **Save** button, and the role's row on the Roles list says **View**.

## `/protocols` — Protocols (Milestone 8)

```
┌─ Protocols ─────────────────────────────────────────── [+ Upload protocol] ─┐
│ URL                                         Version  Status    Loaded at     │
│ http://openphc.org/fhir/PlanDefinition/anc  1.0.0    ACTIVE    2026-11-25    │
│ http://openphc.org/fhir/PlanDefinition/emr  2.1.0    RETIRED   2026-10-02    │
│                                                         ◂ 1 2 ▸  20/page    │
└───────────────────────────────────────────────────────────────────────────────┘
```

- **Calls the protocol service through the gateway**, directly, with the user's token:
  `/v1/protocol/protocol-definitions` — there is no admin-service endpoint in between. In development the dev
  server forwards `/v1/protocol` to the gateway (port 8090), which routes to the protocol service (8091).
- **List:** URL, version, status, loaded-at; server-paged (`page`, `size`, `sort`), newest first. Each row links
  to the detail view.
- **Detail** (`/protocols/:id`): url, version, status, loaded-at and canonical, the stored definition as read-only
  formatted JSON with a Copy button (it says so if the browser refuses), plus **Retire**. Retire asks first, in
  place: *it stops matching new events straight away; patients already enrolled are not affected; it can't be
  undone from this console.* A retired protocol shows RETIRED (from a real refetch) and offers no Retire. No delete
  in v1.
- **Upload** (`/protocols/new`): pick a `.json` file or paste (a file over 5 MB is refused unread). Checked **in the browser before anything is sent**: valid JSON,
  `resourceType` is `PlanDefinition`, `url` and `version` present. A **preview** shows url, version and the
  number of actions; **Upload** sends `{ "planDefinitionJson": "<the resource as a string>" }`. The protocol
  service's own validation *warnings* are only logged by it, so the preview can't show them.
- **Server outcomes inline:** decided by HTTP status. A `400`/`422` rejection shows the protocol service's own
  reason; the same `(url, version)` twice — which the service answers with **`400`**, not `409` — is explained
  ("this version is already loaded — change the version in the file, or retire the old one"); **any `5xx` or a
  network failure** shows "Protocol service unavailable — nothing was uploaded / changed" (with a Retry on the
  list and detail), because the gateway answers a down protocol service with a bare `500`, not `502`/`503`;
  a `403` with the gateway's JSON body shows "your role isn't allowed to do this", but an **empty** `403` — the
  gateway's CORS refusal, which hits upload and retire while list and detail still work — says the gateway blocked
  the request and the console's address is probably missing from its allowed origins, so it is not blamed on the role. After a successful upload the list shows
  "Uploaded <url> <version>". No optimistic UI: the list refetches after an upload or retire.
- **Who sees and who may use it.** The **Protocols tab** appears for a role that has it ticked (at the person's next
  token renewal); the **calls** work only if the role also has gateway permission rows for them. `SUPER_ADMIN` has both.
  Any other role needs a `SUPER_ADMIN` to tick the tab and add three rows on its Permissions tab (`GET /admin/v1/me`, `GET`
  and `POST /v1/protocol/protocol-definitions/**`; this console no longer calls `GET /admin/v1/me/menus`) — see
  [cce-admin-service architecture-overview.md §9.9](../../cce-admin-service/docs/architecture-overview.md#99-milestones-78--role-aware-console-and-protocol-management).
- Who uploaded or retired what is **not recorded** in this release (an open question — §9.10 there).
