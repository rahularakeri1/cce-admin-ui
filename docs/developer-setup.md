# Developer Setup — Admin UI

How to run `cce-admin-ui` on your machine. The backend half of the same local setup (Postgres, Keycloak,
`cce-admin-service`, the gateway) is in
[cce-admin-service developer-setup.md](../../cce-admin-service/docs/developer-setup.md).

## Contents

- [Prerequisites](#prerequisites)
- [1. Install and run](#1-install-and-run)
- [2. Configuration](#2-configuration)
- [3. Running against the real backend](#3-running-against-the-real-backend)
- [4. Protocols locally](#4-protocols-locally)
- [5. Tests and scripts](#5-tests-and-scripts)

## Prerequisites

- **Node 20 or later.** Tailwind CSS 4's native engine (`@tailwindcss/oxide`) installs only on Node 20+. On Node 18,
  npm skips it without an error, and the build later fails with "Cannot find native binding".
- npm 10 or later.
- The shared local stack running (`deploy-scripts/local`): Keycloak realm `cce` and `cce-admin-service` on
  `localhost:8085`. See [cce-admin-service developer-setup.md](../../cce-admin-service/docs/developer-setup.md).

## 1. Install and run

```bash
npm install
npm run dev      # http://localhost:3002
```

The Vite dev server forwards API calls, so the browser talks only to `localhost:3002`:

| Path | Forwarded to |
|---|---|
| `/admin/v1/*` | `cce-admin-service`, `http://localhost:8085` (override with `ADMIN_SERVICE_URL`, for example `http://localhost:8090` to go through the gateway) |
| `/v1/protocol/*` | The local gateway, `http://localhost:8090` |

## 2. Configuration

| Variable | Default | Notes |
|---|---|---|
| `VITE_KEYCLOAK_URL` | `<page origin>/auth` | Locally `http://localhost:8081` |
| `VITE_KEYCLOAK_REALM` | none, required | `cce` locally, the same realm as `cce-insights-ui` |
| `VITE_KEYCLOAK_CLIENT_ID` | `cce-admin-ui` | Its own public client with PKCE. The realm seed does not contain it; create it in the Keycloak admin console (redirect URI `http://localhost:3002/*`) |
| `VITE_MENU_ROLES_CLIENT` | `cce-admin-ui` | The client whose `menu-<key>` roles are this console's tabs. Change it only when signing in through another client while the menu roles stay on `cce-admin-ui`. Must equal the service's `KEYCLOAK_ADMIN_MENU_CLIENT_ID` |
| `VITE_API_BASE_URL` | `""` | Put in front of `/admin/v1` and `/v1/protocol`. Empty locally, because the dev server forwards |
| `ADMIN_SERVICE_URL` | `http://localhost:8085` | Dev server only: where `/admin/v1` is forwarded |
| `PORT` | `3002` | Dev server only |

`VITE_*` values are built into the app, so each environment needs its own build.

## 3. Running against the real backend

Start `cce-admin-service` first (its developer-setup). Then:

- **Sign in as a `SUPER_ADMIN`.** The first one is made with the service's `scripts/bootstrap-admin.sh`.
- **The sidebar needs the menu roles in Keycloak.** At startup `cce-admin-service` creates the `menu-admin-*` roles on
  `cce-admin-ui` and gives `SUPER_ADMIN` every menu. A user with no tab sees "No access to the admin console".
- **Menu changes show at token renewal.** A change made on a role's Menus tab shows at the user's next token renewal.
  Switching away from the browser tab and back renews it at once.
- **Invitation emails.** Creating a user makes Keycloak send an email. Locally, run the service's
  `scripts/setup-local-mail.sh` and read the emails in Mailpit at `http://localhost:8025`.

## 4. Protocols locally

The Protocols screens need the whole chain: the dev server (`:3002`) → the local gateway (`:8090`) →
`cce-protocol-service` (`:8091`).

1. Start the protocol service: `cd ../cce-protocol-service && SERVER_PORT=8091 ./gradlew bootRun`.
2. Start the gateway with `cce-admin-service/scripts/run-gateway-local.sh`. It routes `/v1/protocol/**`, and allows
   the origin `http://localhost:3002`.
3. Sign in as a `SUPER_ADMIN`. Its protocol rules come from the admin service's migrations.

The gateway re-reads its rules every `PERMISSIONS_REFRESH_INTERVAL` (5 minutes by default), so nothing needs a restart. If the protocol service is stopped, the
screens say "Protocol service unavailable".

To try an upload, use a copy of `emr-service-protocol.json` with a **different `version`**, because the original is
usually already loaded. Retire only that copy: retiring a protocol stops it matching events.

## 5. Tests and scripts

```bash
npm test           # Vitest, watch mode
npm run test:ci    # Vitest, once
npm run lint       # ESLint
npm run build      # tsc -b, then Vite
```

Tests use MSW for API calls and set the login token directly for the sidebar; see
[api-integration.md §5](api-integration.md#5-test-mocks).
