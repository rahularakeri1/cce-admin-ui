import { Link, NavLink, Outlet, useParams } from "react-router-dom";
import { LockClosedIcon } from "@heroicons/react/24/outline";
import { ApiError } from "../api/client";
import { InlineForbidden } from "../components/InlineForbidden";
import { useRole } from "../hooks/useRoles";

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `border-b-2 px-3 py-2 text-sm font-medium ${
    isActive ? "border-blue-600 text-blue-700" : "border-transparent text-gray-600 hover:text-gray-900"
  }`;

export default function RoleDetailPage() {
  const { id = "" } = useParams();
  const { data: role, isLoading, error } = useRole(id);

  if (isLoading) return <p className="text-sm text-gray-500">Loading role…</p>;
  if (error instanceof ApiError && error.status === 404) {
    return (
      <div>
        <p className="text-sm text-gray-700">Role not found.</p>
        <Link to="/roles" className="text-sm font-medium text-blue-700 hover:underline">
          Back to roles
        </Link>
      </div>
    );
  }
  if (error instanceof ApiError && error.status === 403) return <InlineForbidden message="You can't view this role." />;
  if (error || !role) return <p role="alert" className="text-sm text-red-700">Could not load this role — try reloading.</p>;

  return (
    <div>
      <Link to="/roles" className="text-sm text-blue-700 hover:underline">
        ← Roles
      </Link>
      <h1 className="mt-2 flex items-center gap-2 text-xl font-semibold text-gray-900">
        {role.isSystem && <LockClosedIcon className="h-5 w-5 text-gray-400" aria-label="System role (locked)" />}
        {role.displayName} <span className="font-mono text-base font-normal text-gray-500">({role.name})</span>
      </h1>

      <nav className="mt-4 flex gap-2 border-b border-gray-200" aria-label="Role sections">
        <NavLink to={`/roles/${role.id}`} end className={tabClass}>
          Access
        </NavLink>
      </nav>

      <div className="mt-4">
        <Outlet />
      </div>
    </div>
  );
}
