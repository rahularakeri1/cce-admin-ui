import type { ReactNode } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router-dom";
import { useMe } from "./hooks/useMe";
import { useAdminMenus } from "./hooks/useAdminMenus";
import { logout } from "./auth/keycloak";
import { ApiError } from "./api/client";
import type { AdminTab } from "./lib/adminTabs";
import RolesListPage from "./pages/RolesListPage";
import UserCreatePage from "./pages/UserCreatePage";
import UserDetailPage from "./pages/UserDetailPage";
import UsersListPage from "./pages/UsersListPage";
import RoleDetailPage, { RoleMenusTab } from "./pages/RoleDetailPage";
import RolePermissionsTab from "./pages/RolePermissionsTab";
import ProtocolsListPage from "./pages/ProtocolsListPage";
import ProtocolDetailPage from "./pages/ProtocolDetailPage";
import ProtocolUploadPage from "./pages/ProtocolUploadPage";
import MenusCatalogPage from "./pages/MenusCatalogPage";

// The sidebar is the fixed tab list in lib/adminTabs.ts, filtered by the menu keys in the signed-in person's login
// token (hooks/useAdminMenus.ts) — no call to the admin service. See docs/architecture-overview.md §3.

function NoAccess() {
  return (
    <div role="status" className="mx-auto mt-16 max-w-md rounded-md border border-gray-200 bg-white p-6 text-center">
      <h1 className="text-lg font-semibold text-gray-900">No access to the admin console</h1>
      <p className="mt-2 text-sm text-gray-600">
        Your account is not allowed to open any admin tab. Ask a Super Admin to give your role one.
      </p>
      <button
        type="button"
        onClick={logout}
        className="mt-4 rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
      >
        Sign out
      </button>
    </div>
  );
}

function AdminRoutes({ tabs }: { tabs: AdminTab[] }) {
  const has = (key: string) => tabs.some((t) => t.key === key);
  return (
    <Routes>
      {has("admin-users") && (
        <>
          <Route path="/users" element={<UsersListPage />} />
          <Route path="/users/new" element={<UserCreatePage />} />
          <Route path="/users/:id" element={<UserDetailPage />} />
        </>
      )}
      {has("admin-roles") && (
        <>
          <Route path="/roles" element={<RolesListPage />} />
          <Route path="/roles/:id" element={<RoleDetailPage />}>
            <Route index element={<RoleMenusTab />} />
            <Route path="permissions" element={<RolePermissionsTab />} />
          </Route>
        </>
      )}
      {has("admin-menus") && (
        <>
          <Route path="/menus" element={<MenusCatalogPage />} />
          {/* The Menus screen is read-only now: an old bookmark to an entry's edit form lands on the list. */}
          <Route path="/menus/*" element={<Navigate to="/menus" replace />} />
        </>
      )}
      {has("admin-protocols") && (
        <>
          <Route path="/protocols" element={<ProtocolsListPage />} />
          <Route path="/protocols/new" element={<ProtocolUploadPage />} />
          <Route path="/protocols/:id" element={<ProtocolDetailPage />} />
        </>
      )}
      {/* Anything the user may not open (and "/") lands on their first allowed tab, never on a forbidden one. */}
      <Route path="*" element={<Navigate to={tabs[0].path} replace />} />
    </Routes>
  );
}

export default function App() {
  const { data: me, isLoading, error } = useMe();
  // Fixed order from lib/adminTabs.ts, so the first one is the landing page.
  const tabs = useAdminMenus();
  const body: ReactNode = tabs.length > 0 ? <AdminRoutes tabs={tabs} /> : <NoAccess />;

  return (
    <div className="flex min-h-screen bg-gray-50">
      <nav className="w-56 flex-none border-r border-gray-200 bg-white p-4" aria-label="Admin tabs">
        <div className="mb-6 text-lg font-bold text-gray-900">CCE Admin</div>
        <ul className="space-y-1">
          {tabs.map((item) => (
            <li key={item.key}>
              <NavLink
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ${
                    isActive ? "bg-blue-50 text-blue-700" : "text-gray-700 hover:bg-gray-100"
                  }`
                }
              >
                <item.icon aria-hidden="true" className="h-5 w-5 flex-none" />
                <span>{item.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-gray-200 bg-white px-6 py-3">
          <div className="text-sm text-gray-600">
            {isLoading ? (
              "Loading…"
            ) : me ? (
              <>
                Signed in as <span className="font-medium text-gray-900">{me.username}</span>{" "}
                <span className="text-gray-400">
                  ({me.roles.length > 0 ? me.roles.join(", ") : "no roles"})
                </span>
              </>
            ) : error instanceof ApiError && error.status === 403 ? (
              <span className="text-red-700">
                Your account has no access to the admin console — ask a Super Admin to add you.
              </span>
            ) : (
              <span className="text-red-700">Could not load your profile — try reloading.</span>
            )}
          </div>
          <button
            type="button"
            onClick={logout}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Sign out
          </button>
        </header>

        <main className="flex-1 p-6">{body}</main>
      </div>
    </div>
  );
}
