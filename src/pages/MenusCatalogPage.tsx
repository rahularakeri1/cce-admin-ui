import { Link } from "react-router-dom";
import { ApiError } from "../api/client";
import type { ConsoleName } from "../api/menus";
import { InlineForbidden } from "../components/InlineForbidden";
import { MenuIcon } from "../lib/menuIcons";
import { useMenuCatalog } from "../hooks/useMenus";

const GROUPS: { console: ConsoleName; title: string }[] = [
  { console: "INSIGHTS", title: "Insights" },
  { console: "ADMIN", title: "Admin console" },
];

/**
 * The pages each console can show, read-only (GET /menus). The list is fixed in the consoles' code and changes only with
 * a release; which role sees which page is set on the role's Menus tab.
 */
export default function MenusCatalogPage() {
  const catalog = useMenuCatalog();

  if (catalog.isLoading) return <p className="text-sm text-gray-500">Loading menus…</p>;
  if (catalog.error instanceof ApiError && catalog.error.status === 403) {
    return <InlineForbidden message="You can't view the menu list." />;
  }
  if (catalog.error || !catalog.data) {
    return (
      <p role="alert" className="text-sm text-red-700">
        Could not load the menu list — try reloading.
      </p>
    );
  }

  return (
    <div>
      <h1 className="text-xl font-semibold text-gray-900">Menus</h1>
      <p className="mt-1 text-sm text-gray-600">
        The pages each console can show. This list is fixed in the consoles' code; which role sees which page is set
        on each role's Menus tab, under{" "}
        <Link to="/roles" className="font-medium text-blue-700 hover:underline">
          Roles
        </Link>
        .
      </p>

      <table className="mt-4 w-full border-collapse overflow-hidden rounded-md border border-gray-200 bg-white text-left text-sm">
        <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
          <tr>
            <th className="px-3 py-2 font-medium">#</th>
            <th className="px-3 py-2 font-medium">Label</th>
            <th className="px-3 py-2 font-medium">Key</th>
            <th className="px-3 py-2 font-medium">Path</th>
          </tr>
        </thead>
        {GROUPS.map((group) => {
          const items = catalog.data
            .filter((m) => m.console === group.console)
            .sort((a, b) => a.sortOrder - b.sortOrder);
          if (items.length === 0) return null;
          return (
            <tbody key={group.console} aria-label={group.title} className="divide-y divide-gray-100">
              <tr className="bg-gray-50">
                <th colSpan={4} scope="colgroup" className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {group.title}
                </th>
              </tr>
              {items.map((menu, index) => (
                <tr key={menu.menuKey}>
                  <td className="px-3 py-2 text-xs text-gray-500">{index + 1}</td>
                  <td className="px-3 py-2 text-gray-900">
                    <span className="inline-flex items-center gap-2">
                      <MenuIcon name={menu.icon} />
                      <span>{menu.label}</span>
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-gray-600">{menu.menuKey}</td>
                  <td className="px-3 py-2 font-mono text-xs text-gray-600">{menu.path}</td>
                </tr>
              ))}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
