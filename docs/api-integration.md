# API Integration — Admin UI

How the console calls its APIs: the client, the hooks, error handling, sign-in headers and test mocks. The endpoints
themselves (fields, rules, error codes) are in
[cce-admin-service api-reference.md](../../cce-admin-service/docs/api-reference.md); this document does not repeat them.

## Contents

- [1. API client](#1-api-client)
- [2. Hooks](#2-hooks)
- [3. Errors by `error.code`](#3-errors-by-errorcode)
- [4. Sign-in header](#4-sign-in-header)
- [5. Test mocks](#5-test-mocks)
- [6. Where requests go](#6-where-requests-go)

## 1. API client

`api/client.ts` is the one place that calls the admin service:

```typescript
const BASE_URL = `${import.meta.env.VITE_API_BASE_URL ?? ""}/admin/v1`;

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<ApiEnvelope<T>> {
  const token = getToken();
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, body?.error?.code ?? "UNKNOWN", body?.error?.message ?? res.statusText);
  }
  return body as ApiEnvelope<T>; // { data, pagination?, warnings? }
}
```

One module per resource builds on it, each a small set of typed functions. No code outside `api/` calls `fetch`.

| Module | Functions | Endpoints |
|---|---|---|
| `api/users.ts` | `listUsers`, `createUser`, `getUser`, `updateUser`, `setUserStatus`, `replaceUserRoles`, `resetUserPassword` | `/users…` |
| `api/roles.ts` | `listRoles`, `getRole`, `createRole`, `deleteRole`, `getRoleAccess`, `replaceRoleAccess` | `/roles…` |
| `api/protocols.ts` | list, get, upload, retire, `rebuildProtocolIndex` | `cce-protocol-service` through the gateway, via `api/protocolClient.ts` |
| `api/dashboard.ts` | `getDashboard` | `/dashboard` |

`api/dashboard.ts` is typed after [api-reference.md § Home dashboard](../../cce-admin-service/docs/api-reference.md#home-dashboard).
Its `null` parts (database not readable) are a valid answer, not an error, so the types allow them. Home reads
`checks.database` (to say why a part couldn't be loaded). It counts protocols with `api/protocols.ts`' `listProtocols(0, 200)`;
there is no new protocol call.

`getRoleAccess` and `replaceRoleAccess` are typed after [api-reference.md § access](../../cce-admin-service/docs/api-reference.md#get-adminv1rolesidaccess-put-adminv1rolesidaccess):
`GET` returns `{ screenKeys, otherRules, incomplete, outOfStep }`; `PUT` sends `{ screenKeys, removeRules }` and returns the same shape. The
Protocols tab's reindex is one more protocol call, `POST /v1/protocol/protocol-definitions/{id}/rebuild-index`. The mock handlers answer
`/roles/:id/access` from an in-memory role, with variants a test can switch on (out of step, `409`, `502`).

What each function returns:

- **List functions keep the paging.** `listUsers` returns `{ users, pagination }`, because the Users screen needs
  `total`, `page` and `pageSize`.
- **Create and update return warnings.** `createUser` and `updateUser` return the user plus the `warnings` array, so a
  screen can show "the email could not be sent" without treating it as a failure.
- **Other functions return only `data`.**

The signed-in user's tabs are not an API call: they come from the login token
([architecture-overview.md §4](architecture-overview.md#4-the-sidebar-comes-from-the-login-token)).

## 2. Hooks

Screens never import `api/` directly. They use one hook per endpoint group, in `hooks/`:

```typescript
// hooks/useUsers.ts
export const usersKey = ["users"] as const;

export function useUsers(params: UserListParams) {
  return useQuery({
    queryKey: [...usersKey, params],
    queryFn: () => listUsers(params),
    placeholderData: keepPreviousData, // no empty table between pages
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createUser,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: usersKey }),
  });
}
```

Every mutation waits for the server and refreshes the affected queries on success. No hook writes to the cache before
the server answers (`onMutate`): there are no optimistic updates in this console.

## 3. Errors by `error.code`

Screens decide by `ApiError.code`, not only by status, because several codes share one status. For example, `409` covers
`EMAIL_IN_USE`, `DUPLICATE_ROLE_NAME`, `ROLE_IN_USE`, `SYSTEM_ROLE_IMMUTABLE` and the menu rules (see
[api-reference.md § Error codes](../../cce-admin-service/docs/api-reference.md#error-codes)).

```typescript
try {
  await createUser.mutateAsync(formValues);
} catch (e) {
  if (e instanceof ApiError) {
    if (e.code === "EMAIL_IN_USE") setFieldError("email", "Email already in use");
    else if (e.code === "KEYCLOAK_ERROR") setShowKeycloakError(true); // shared component
    else setFormError(e.message);
  }
}
```

`KEYCLOAK_ERROR` is always shown by one shared component, `KeycloakErrorNotice`, used by the user-create form, the user
detail screen and both tabs of the role screen
([architecture-overview.md §6](architecture-overview.md#6-how-a-change-is-saved)). Its wording is never repeated per
screen.

## 4. Sign-in header

`client.ts` attaches `Authorization: Bearer <token>` from the live Keycloak session on every request. There is no
switch to turn this off. `main.tsx` finishes sign-in before rendering, so no request can be made without a token.

## 5. Test mocks

Unit tests use MSW handlers (`src/mocks/handlers.ts`) that follow the JSON examples in
[api-reference.md](../../cce-admin-service/docs/api-reference.md), including error bodies. Flags in `failureFlags` let a
test force a failure path without a real backend:

- `createUserKeycloakShouldFail`: `POST /users` answers `502 KEYCLOAK_ERROR`;
- `createUserEmailShouldFail`: `POST /users` answers `201` with a warning.

`GET /dashboard` has a handler that returns the example from api-reference.md, plus variants a test can switch on: the
partial answer (database `DOWN`, `null` parts), `502 KEYCLOAK_ERROR`, and `people.capped: true`. `GET /users` honours the
`attention` filter in the handler, so Home's links can be followed in a test.

The signed-in user's tabs come from the token, so tests set the token instead of mocking a call
(`test-utils/token.ts`: `setTokenMenuKeys`, and `renewTokenWith` for a renewal).

## 6. Where requests go

| Environment | `/admin/v1/*` | `/v1/protocol/*` |
|---|---|---|
| Local development | The Vite dev server forwards to `cce-admin-service` on `localhost:8085` (or `ADMIN_SERVICE_URL`) | The Vite dev server forwards to the local gateway on `localhost:8090` |
| Deployed | `gateway-service` | `gateway-service` |

The dev server forwards requests, so no CORS setup is needed locally. In a deployed environment the console's origin
must be in the gateway's `ALLOWED_ORIGINS`. Without it, browser `POST`s are refused with an empty `403` while `GET`s still
work (see
[cce-admin-service deployment-guide.md](../../cce-admin-service/docs/deployment-guide.md#protocol-management)).
