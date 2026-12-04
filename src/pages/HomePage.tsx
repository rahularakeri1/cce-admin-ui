import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { format, formatDistanceToNow } from "date-fns";
import { CheckCircleIcon, ExclamationTriangleIcon, QuestionMarkCircleIcon } from "@heroicons/react/24/outline";
import { ApiError } from "../api/client";
import type { Attention } from "../api/users";
import type { Dashboard, FailedChange, RecentChange } from "../api/dashboard";
import type { ProtocolDefinition } from "../api/protocols";
import { InlineForbidden } from "../components/InlineForbidden";
import { useAdminMenus } from "../hooks/useAdminMenus";
import { HOME_PROTOCOL_PAGE_SIZE, useDashboard, useHomeProtocols } from "../hooks/useDashboard";
import { ATTENTION } from "../lib/attention";
import { auditActionLabel, failedOperationLabel } from "../lib/auditActions";
import { classifyProtocolError } from "../lib/protocolErrors";

// Home (docs/pages-and-wireframes.md § Home): what state the console is in, what needs attention, what changed. It only
// reads; every action happens on the page a link leads to. Its cards follow the person's tabs: the summary needs
// admin-users (SUPER_ADMIN only), the Protocols card needs admin-protocols.

const ATTENTION_ORDER: Attention[] = ["INVITE_PENDING", "INVITE_EXPIRED", "RESET_PENDING", "EMAIL_UNVERIFIED"];

const exact = (iso: string) => format(new Date(iso), "dd MMM yyyy HH:mm");

function Card({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={`rounded-md border border-gray-200 bg-white p-4 ${className}`}>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">{title}</h2>
      {children}
    </section>
  );
}

function Loading() {
  return <p className="text-sm text-gray-400">Loading…</p>;
}

/** A card's own placeholder, so one slow source never blanks the others. */
function Placeholder({ title, wide = false }: { title: string; wide?: boolean }) {
  return (
    <Card title={title} className={wide ? "md:col-span-3" : ""}>
      <Loading />
    </Card>
  );
}

function Warning({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-1.5 text-sm text-amber-800">
      <ExclamationTriangleIcon aria-hidden="true" className="mt-0.5 h-4 w-4 flex-none" />
      <div>{children}</div>
    </div>
  );
}

function CountLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="text-blue-700 hover:underline">
      {children}
    </Link>
  );
}

// ---- People ------------------------------------------------------------------------------------------------------------

function PeopleCard({ people }: { people: Dashboard["people"] }) {
  const needing = ATTENTION_ORDER.filter((a) => people.attention[a] > 0);
  const capped = people.capped;
  return (
    <Card title="People">
      <ul className="space-y-1 text-sm text-gray-800">
        <li>
          <CountLink to="/users">{capped ? "1000+" : people.total} total</CountLink>
        </li>
        <li>
          <CountLink to="/users?status=ACTIVE">{people.active} active</CountLink>
        </li>
        <li>
          <CountLink to="/users?status=INACTIVE">{people.inactive} inactive</CountLink>
        </li>
      </ul>
      {needing.length > 0 && (
        <div className="mt-3">
          <Warning>
            <p className="font-medium">Needs attention</p>
            <ul className="mt-1 space-y-0.5">
              {needing.map((a) => (
                <li key={a}>
                  <CountLink to={`/users?attention=${a}`}>
                    {people.attention[a]} {ATTENTION[a].label.toLowerCase()}
                  </CountLink>
                </li>
              ))}
            </ul>
          </Warning>
        </div>
      )}
      {capped && (
        <p className="mt-3 text-xs text-gray-500">
          The counts cover the first 1000 people Keycloak returned; there are more.
        </p>
      )}
    </Card>
  );
}

// ---- Roles -------------------------------------------------------------------------------------------------------------

function RolesCard({ roles }: { roles: Dashboard["roles"] }) {
  return (
    <Card title="Roles">
      <p className="text-sm text-gray-800">
        <CountLink to="/roles">
          {roles.total} console {roles.total === 1 ? "role" : "roles"}
        </CountLink>
      </p>
      {roles.withoutMembers.length > 0 && (
        <p className="mt-2 text-sm text-gray-600">
          No members:{" "}
          {roles.withoutMembers.map((r, i) => (
            <span key={r.id}>
              {i > 0 && ", "}
              <Link to={`/roles/${r.id}`} title={r.displayName} className="font-mono text-blue-700 hover:underline">
                {r.name}
              </Link>
            </span>
          ))}
        </p>
      )}
      {roles.missingConsoleRule === null ? (
        <p className="mt-2 text-sm text-gray-500">The console-access check couldn't be run: the database can't be read.</p>
      ) : (
        roles.missingConsoleRule.length > 0 && (
          <div className="mt-2">
            <Warning>
              <p className="font-medium">Can't open the console</p>
              <ul className="mt-1 space-y-0.5">
                {roles.missingConsoleRule.map((r) => (
                  <li key={r.id}>
                    <Link to={`/roles/${r.id}/permissions`} title={r.displayName} className="font-mono text-blue-700 hover:underline">
                      {r.name}
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-amber-700">
                These roles have an admin tab but no permission for <code>GET /admin/v1/me</code>, so their people are refused
                — add it on the role's Permissions tab.
              </p>
            </Warning>
          </div>
        )
      )}
    </Card>
  );
}

// ---- Protocols ---------------------------------------------------------------------------------------------------------

/** Protocol URLs with more than one ACTIVE version: patients are enrolled on both. */
function duplicateActive(items: ProtocolDefinition[]): [string, ProtocolDefinition[]][] {
  const byUrl = new Map<string, ProtocolDefinition[]>();
  for (const p of items) {
    if (p.status !== "ACTIVE") continue;
    byUrl.set(p.url, [...(byUrl.get(p.url) ?? []), p]);
  }
  return [...byUrl.entries()]
    .filter(([, versions]) => versions.length > 1)
    .map(([url, versions]) => [url, [...versions].sort((a, b) => a.version.localeCompare(b.version, undefined, { numeric: true }))]);
}

function ProtocolsCard() {
  const protocols = useHomeProtocols(true);
  if (protocols.isLoading) return <Placeholder title="Protocols" />;
  if (protocols.error) {
    const failure = classifyProtocolError(protocols.error, "load");
    return (
      <Card title="Protocols">
        <p role="alert" className="text-sm text-red-700">
          {failure.message}
        </p>
        {failure.kind === "unavailable" && (
          <button
            type="button"
            onClick={() => protocols.refetch()}
            className="mt-2 rounded-md border border-gray-300 px-3 py-1 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Retry
          </button>
        )}
      </Card>
    );
  }
  const page = protocols.data!;
  const active = page.items.filter((p) => p.status === "ACTIVE").length;
  const retired = page.items.filter((p) => p.status === "RETIRED").length;
  const duplicates = duplicateActive(page.items);
  return (
    <Card title="Protocols">
      <p className="text-sm text-gray-800">
        <CountLink to="/protocols">
          {active} active · {retired} retired
        </CountLink>
      </p>
      {page.total > page.items.length && (
        <p className="mt-1 text-xs text-gray-500">
          Counts cover the newest {HOME_PROTOCOL_PAGE_SIZE} of {page.total} protocols.
        </p>
      )}
      {duplicates.map(([url, versions]) => (
        <div key={url} className="mt-2">
          <Warning>
            <p className="font-medium">{versions.length} ACTIVE versions of one protocol:</p>
            <p className="break-all font-mono text-xs">{url}</p>
            <p className="mt-0.5">
              {versions.map((v, i) => (
                <span key={v.id}>
                  {i > 0 && ", "}
                  <Link to={`/protocols/${v.id}`} className="text-blue-700 hover:underline">
                    {v.version}
                  </Link>
                </span>
              ))}
            </p>
            <p className="mt-0.5 text-xs text-amber-700">Patients are enrolled on each — retire the one you don't want.</p>
          </Warning>
        </div>
      ))}
    </Card>
  );
}

// ---- System checks -----------------------------------------------------------------------------------------------------

type CheckState = "ok" | "warn" | "unknown";

function Check({ state, children }: { state: CheckState; children: ReactNode }) {
  const Icon = state === "ok" ? CheckCircleIcon : state === "warn" ? ExclamationTriangleIcon : QuestionMarkCircleIcon;
  const color = state === "ok" ? "text-green-700" : state === "warn" ? "text-amber-800" : "text-gray-500";
  return (
    <li className={`flex items-start gap-1.5 text-sm ${color}`}>
      <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 flex-none" />
      <span>{children}</span>
    </li>
  );
}

function SystemChecksCard({ checks }: { checks: Dashboard["checks"] }) {
  return (
    <Card title="System checks" className="md:col-span-3">
      <ul className="flex flex-wrap gap-x-8 gap-y-1">
        {checks.database === "UP" ? (
          <Check state="ok">Database</Check>
        ) : (
          <Check state="warn">Database can't be read — recent changes can't be shown</Check>
        )}
        {checks.email === "SET" && <Check state="ok">Email server set</Check>}
        {checks.email === "NOT_SET" && (
          <Check state="warn">Email not set — invitations and password emails can't be sent</Check>
        )}
        {checks.email === "UNKNOWN" && <Check state="unknown">Email couldn't be checked</Check>}
        {checks.bruteForceProtection === "ON" && <Check state="ok">Brute-force protection on</Check>}
        {checks.bruteForceProtection === "OFF" && (
          <Check state="warn">Brute-force protection off — repeated wrong passwords don't lock an account</Check>
        )}
        {checks.bruteForceProtection === "UNKNOWN" && <Check state="unknown">Brute-force protection couldn't be checked</Check>}
      </ul>
    </Card>
  );
}

// ---- Recent changes ----------------------------------------------------------------------------------------------------

function entityPath(entityType: string, entityId: string): string | null {
  if (entityType === "USER") return `/users/${entityId}`;
  if (entityType === "ROLE") return `/roles/${entityId}`;
  return null;
}

function Which({ change }: { change: RecentChange }) {
  const text = change.entityLabel ?? change.entityId.slice(0, 8);
  const path = entityPath(change.entityType, change.entityId);
  return path ? (
    <Link to={path} className="text-blue-700 hover:underline">
      {text}
    </Link>
  ) : (
    <span>{text}</span>
  );
}

function FailedRow({ change }: { change: FailedChange }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 border-t border-amber-100 py-1.5 text-sm">
      <span className="w-28 flex-none text-gray-600">{format(new Date(change.createdAt), "dd MMM HH:mm")}</span>
      <span className="w-28 flex-none text-gray-700">{change.actorUsername || "a script"}</span>
      <span className="w-40 flex-none text-amber-900" title={change.reason ?? undefined}>
        {failedOperationLabel(change.operation)}
      </span>
      <span className="w-32 flex-none font-mono text-xs text-gray-800">{change.username ?? change.entityId.slice(0, 8)}</span>
      {change.personExists ? (
        <Link
          to={`/users/${change.entityId}`}
          title="Check this person — Keycloak may not match what was asked"
          className="text-blue-700 hover:underline"
        >
          Open person
        </Link>
      ) : (
        <span className="text-gray-600">
          Account removed —{" "}
          <Link to="/users/new" className="text-blue-700 hover:underline">
            Create again
          </Link>
        </span>
      )}
    </li>
  );
}

function FailedChanges({ activity }: { activity: Dashboard["activity"] }) {
  const [open, setOpen] = useState(false);
  const count = activity.failedLast30Days ?? 0;
  if (count === 0) return null;
  const listed = activity.failed ?? [];
  return (
    <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2">
      <div className="flex items-center justify-between gap-3">
        <Warning>
          {count} failed {count === 1 ? "change" : "changes"} in the last 30 days
        </Warning>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="rounded border border-amber-300 bg-white px-2 py-0.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
        >
          {open ? "Hide" : "Show"}
        </button>
      </div>
      {open && (
        <>
          <ul aria-label="Failed changes" className="mt-2">
            {listed.map((f) => (
              <FailedRow key={f.id} change={f} />
            ))}
          </ul>
          {count > listed.length && (
            <p className="mt-1 text-xs text-amber-800">
              Showing {listed.length} of {count}.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function RecentChangesCard({ activity, databaseDown }: { activity: Dashboard["activity"]; databaseDown: boolean }) {
  return (
    <Card title="Recent changes" className="md:col-span-3">
      {activity.recent === null ? (
        <p className="text-sm text-gray-500">
          {databaseDown ? "Recent changes couldn't be loaded: the database can't be read." : "Recent changes couldn't be loaded."}
        </p>
      ) : (
        <>
          <FailedChanges activity={activity} />
          {activity.recent.length === 0 ? (
            <p className="text-sm text-gray-500">No changes yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-1 pr-4 font-medium">When</th>
                  <th className="py-1 pr-4 font-medium">Who</th>
                  <th className="py-1 pr-4 font-medium">What</th>
                  <th className="py-1 font-medium">Which</th>
                </tr>
              </thead>
              <tbody>
                {activity.recent.map((c) => (
                  <tr key={c.id} className="border-t border-gray-100">
                    <td className="py-1.5 pr-4 text-gray-600" title={exact(c.createdAt)}>
                      {formatDistanceToNow(new Date(c.createdAt), { addSuffix: true })}
                    </td>
                    <td className="py-1.5 pr-4 text-gray-700">{c.actorUsername || "a script"}</td>
                    <td className="py-1.5 pr-4 text-gray-800">{auditActionLabel(c.action)}</td>
                    <td className="py-1.5">
                      <Which change={c} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </Card>
  );
}

// ---- The page ----------------------------------------------------------------------------------------------------------

function SummaryProblem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (error instanceof ApiError && error.status === 403) {
    return <InlineForbidden message="You can't view the summary." />;
  }
  const keycloakDown = error instanceof ApiError && error.code === "KEYCLOAK_SYNC_FAILED";
  return (
    <div role="alert" className="flex items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      <span>
        {keycloakDown
          ? "Keycloak can't be reached — people and roles can't be shown right now."
          : "Couldn't load the summary."}
      </span>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-md border border-red-300 bg-white px-3 py-1 text-sm font-medium text-red-800 hover:bg-red-100"
      >
        Retry
      </button>
    </div>
  );
}

export default function HomePage() {
  const tabs = useAdminMenus();
  const showSummary = tabs.some((t) => t.key === "admin-users");
  const showProtocols = tabs.some((t) => t.key === "admin-protocols");
  const dashboard = useDashboard(showSummary);
  const protocols = useHomeProtocols(showProtocols);
  const data = dashboard.data;
  const databaseDown = data?.checks.database === "DOWN";
  const loading = dashboard.isLoading;

  function refresh() {
    if (showSummary) void dashboard.refetch();
    if (showProtocols) void protocols.refetch();
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Home</h1>
        <div className="flex items-center gap-3 text-sm text-gray-500">
          {data && <span title={exact(data.generatedAt)}>updated {format(new Date(data.generatedAt), "HH:mm")}</span>}
          <button
            type="button"
            onClick={refresh}
            disabled={dashboard.isFetching || protocols.isFetching}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Refresh
          </button>
        </div>
      </div>

      {showSummary && dashboard.isError && (
        <div className="mb-4">
          <SummaryProblem error={dashboard.error} onRetry={() => void dashboard.refetch()} />
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {showSummary && (data ? <PeopleCard people={data.people} /> : loading && <Placeholder title="People" />)}
        {showSummary && (data ? <RolesCard roles={data.roles} /> : loading && <Placeholder title="Roles" />)}
        {showProtocols && <ProtocolsCard />}
        {showSummary &&
          (data ? <SystemChecksCard checks={data.checks} /> : loading && <Placeholder title="System checks" wide />)}
        {showSummary &&
          (data ? (
            <RecentChangesCard activity={data.activity} databaseDown={databaseDown} />
          ) : (
            loading && <Placeholder title="Recent changes" wide />
          ))}
      </div>

      {!showSummary && !showProtocols && (
        <p className="text-sm text-gray-600">Nothing to summarise for your tabs — use the sidebar.</p>
      )}
    </div>
  );
}
