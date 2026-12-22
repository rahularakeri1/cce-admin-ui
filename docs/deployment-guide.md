# Deployment Guide — Admin UI

How to deploy `cce-admin-ui` to an environment. The backend it needs is covered by
[cce-admin-service deployment-guide.md](../../cce-admin-service/docs/deployment-guide.md).

## Contents

- [1. Build](#1-build)
- [2. Serving](#2-serving)
- [3. Before the first deploy](#3-before-the-first-deploy)

## 1. Build

```bash
npm ci
npm run build    # tsc -b, then Vite → static files in dist/
```

The output is static files, served by any web server. This repository has no Dockerfile; the container image is built
by the platform's own pipeline.

The `VITE_*` values are **built into the files**, so each environment needs its own build, with no settings injected at
runtime:

| Variable | Value for an environment |
|---|---|
| `VITE_KEYCLOAK_URL` | The environment's Keycloak base URL. Leave it unset if Keycloak is served at `<console origin>/auth` |
| `VITE_KEYCLOAK_REALM` | `cce` |
| `VITE_KEYCLOAK_CLIENT_ID` | `cce-admin-ui` |
| `VITE_API_BASE_URL` | Empty when the web server forwards the API paths (below); otherwise the gateway's URL |

## 2. Serving

The web server must:

1. **Serve the app**, sending `index.html` for any path that is not a file, so links like `/users/123` work when opened
   directly.
2. **Forward `/admin/v1/*` and `/v1/protocol/*` to `gateway-service`**, never straight to `cce-admin-service` or
   `cce-protocol-service`. Those services are not internet-facing (see
   [cce-admin-service deployment-guide.md § Network](../../cce-admin-service/docs/deployment-guide.md#network)).
3. **Send the usual security headers.**

An example with Caddy:

```caddyfile
:3002 {
    encode zstd gzip
    handle /admin/v1/* {
        reverse_proxy gateway-service:8090
    }
    handle /v1/protocol/* {
        reverse_proxy gateway-service:8090
    }
    handle {
        root * /srv
        try_files {path} /index.html
        file_server
    }
    header {
        X-Frame-Options "SAMEORIGIN"
        X-Content-Type-Options "nosniff"
        Referrer-Policy "strict-origin-when-cross-origin"
    }
}
```

## 3. Before the first deploy

- **`cce-admin-service` is deployed** and reachable through `gateway-service`, with its realm setup done
  ([cce-admin-service deployment-guide.md § First deploy](../../cce-admin-service/docs/deployment-guide.md#first-deploy-to-a-new-environment)).
- **A Keycloak client `cce-admin-ui`** (public, Authorization Code + PKCE) exists in the realm, with the console's URL as
  a valid redirect URI. The realm seed (`deploy-scripts/k8s/seeds/cce-realm.json`) does not contain it, so create it or
  add it to the seed.
- **The client has the `cce_admin_menus` mapper** in its dedicated scope (a User Attribute mapper with *Aggregate attribute
  values* on, which reads the user's groups), and the `cce-profile` default scope. The service's
  `scripts/setup-realm-attributes.py` adds both. Without the mapper the token has no menus and the sidebar shows nothing.
- **Upgrading from user menu copies:** deploy this console after `cce-admin-service` has moved the menus to groups
  ([cce-admin-service deployment-guide.md, Moving menus from user copies to groups](../../cce-admin-service/docs/deployment-guide.md#moving-menus-from-user-copies-to-groups)). The claim is the same, so this
  console needs no change.
- **The console's origin is in the gateway's `ALLOWED_ORIGINS`.** Otherwise the gateway refuses browser `POST`s (create,
  save, upload, retire) with an empty `403`
  ([cce-admin-service deployment-guide.md § Protocol management](../../cce-admin-service/docs/deployment-guide.md#protocol-management)).
- **The first `SUPER_ADMIN` user exists.** It is made with `cce-admin-service`'s `scripts/bootstrap-admin.sh`; the
  console has no way to create the first user.
- **The token lifespan is a realm setting.** A role or menu change reaches a user at their next token renewal, and a
  deactivated user's token stays valid at the gateway until it expires. A short lifespan (a few minutes) makes both apply
  sooner.
