import { Fragment, useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import { Link } from "react-router-dom";
import { format, formatDistanceToNow } from "date-fns";
import {
  ClockIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  ShieldCheckIcon,
  UsersIcon,
} from "@heroicons/react/24/outline";
import { ApiError } from "../api/client";
import type { Attention } from "../api/users";
import type { Dashboard, FailedChange, RecentChange } from "../api/dashboard";
import type { ProtocolDefinition } from "../api/protocols";
import { InfoTip } from "../components/InfoTip";
import { InlineForbidden } from "../components/InlineForbidden";
import { useAdminMenus } from "../hooks/useAdminMenus";
import { HOME_PROTOCOL_PAGE_SIZE, useDashboard, useHomeProtocols } from "../hooks/useDashboard";
import { ATTENTION } from "../lib/attention";
import { auditActionLabel, failedOperationLabel } from "../lib/auditActions";
import { classifyProtocolError } from "../lib/protocolErrors";

// Home (docs/pages-and-wireframes.md § Home): what state the console is in, what needs attention, what changed. It only
// reads; every action happens on the page a link leads to. Its cards follow the person's tabs: the summary needs
// admin-users (SUPER_ADMIN only), the Protocols card needs admin-protocols. There is no system-checks row: the dashboard
// still carries `checks`, but Home reads only `checks.database`, to say why a part couldn't be loaded.
//
// The look follows the Insights console's Dashboard: a page header with a description, small uppercase section labels, and
// one rounded card of three-column tiles (tinted icon chip, ⓘ tooltip, big number, one context line).

const ATTENTION_ORDER: Attention[] = ["INVITE_PENDING", "INVITE_EXPIRED", "RESET_PENDING", "EMAIL_UNVERIFIED"];

const exact = (iso: string) => format(new Date(iso), "dd MMM yyyy HH:mm");

type IconType = ComponentType<SVGProps<SVGSVGElement>>;

function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="mb-3 mt-8 text-xs font-semibold uppercase tracking-wide text-gray-400">{children}</p>;
}

function HoverLink({ to, className = "", ...rest }: { to: string; className?: string; "aria-label"?: string; title?: string; children: ReactNode }) {
  return <Link to={to} className={`hover:underline ${className}`} {...rest} />;
}

/** The one look every warning on Home shares: amber box, amber icon, dark amber text. */
const WARN_BOX = "rounded-lg border border-amber-200 bg-amber-50 text-amber-900";

/**
 * A note inside a tile, always built the same way: an icon and a bold title, then one line per item (links), then an
 * optional small hint saying what it means or what to do. "warning" (amber) is something to act on; "info" (grey) is
 * only good to know.
 */
function Notice({
  tone = "warning",
  title,
  hint,
  children,
}: {
  tone?: "warning" | "info";
  title: ReactNode;
  hint?: ReactNode;
  children?: ReactNode;
}) {
  const warning = tone === "warning";
  const Icon = warning ? ExclamationTriangleIcon : InformationCircleIcon;
  return (
    <div className={`flex gap-2.5 px-3 py-2.5 text-sm ${warning ? WARN_BOX : "rounded-lg border border-gray-200 bg-gray-50 text-gray-800"}`}>
      <Icon aria-hidden="true" className={`mt-0.5 h-4 w-4 flex-none ${warning ? "text-amber-600" : "text-gray-400"}`} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {children && <ul className="mt-1 space-y-0.5">{children}</ul>}
        {hint && <p className={`mt-2 text-xs leading-snug ${warning ? "text-amber-800" : "text-gray-500"}`}>{hint}</p>}
      </div>
    </div>
  );
}

/** Inline warning text (no box), for the failed-changes line. */
function Warning({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 text-sm font-semibold">
      <ExclamationTriangleIcon aria-hidden="true" className="mt-0.5 h-4 w-4 flex-none text-amber-600" />
      <div>{children}</div>
    </div>
  );
}

interface TileProps {
  icon: IconType;
  iconClass: string;
  title: string;
  /** How the figure is worked out (the ⓘ tooltip). */
  info: string;
  /** The tile's own placeholder: one slow source never blanks the others. */
  loading?: boolean;
  /** The big number, usually a link to the page that lists it. null shows a dash (nothing to count). */
  value: ReactNode;
  /** One line under the number. */
  context?: ReactNode;
  /** A small grey remark under the context. */
  note?: ReactNode;
  /** Notices under the context (a few `Notice`s). The last one grows to the tile's bottom, so the boxes end level across tiles. */
  children?: ReactNode;
  /** Which way the ⓘ tooltip opens: "right" for the last tile, so it doesn't run past the page edge. */
  tipAlign?: "left" | "right";
}

function Tile({ icon: Icon, iconClass, title, info, loading = false, value, context, note, children, tipAlign = "left" }: TileProps) {
  const dash = loading || value === null;
  return (
    <section aria-label={title} aria-busy={loading} className="flex h-full flex-col py-4 lg:py-5">
      <span className={`flex h-12 w-12 items-center justify-center rounded-xl ${iconClass}`}>
        <Icon aria-hidden="true" className="h-6 w-6" />
      </span>
      <div className="mt-4 flex items-center gap-1.5">
        <h2 className="text-base font-semibold text-gray-600">{title}</h2>
        <InfoTip text={info} label={title} align={tipAlign} />
      </div>
      <p className={`mt-1.5 text-5xl font-bold tabular-nums ${dash ? "text-gray-300" : "text-gray-900"}`}>{dash ? "—" : value}</p>
      <div className="mt-2 min-h-[20px] text-sm text-gray-500">{loading ? null : context}</div>
      {!loading && note && <p className="mt-1 text-xs text-gray-500">{note}</p>}
      {!loading && children && <div className="mt-4 flex flex-1 flex-col gap-3 [&>*:last-child]:flex-1">{children}</div>}
    </section>
  );
}

const TILE_COLUMNS: Record<number, string> = { 1: "lg:grid-cols-1", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3" };

/** The tiles in one rounded card, split by hairlines, like the Insights dashboard's indicator card. */
function TileCard({ tiles }: { tiles: ((tipAlign: "left" | "right") => ReactNode)[] }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className={`grid grid-cols-1 ${TILE_COLUMNS[Math.min(tiles.length, 3)]}`}>
        {tiles.map((tile, i) => (
          <div
            key={i}
            // The same gap on both sides of each divider, so a warning never touches the next tile.
            className={`${i > 0 ? "border-t border-gray-100 lg:border-l lg:border-t-0 lg:pl-6" : ""} ${i < tiles.length - 1 ? "lg:pr-6" : ""}`}
          >
            {/* The last of several tiles is at the page's right edge: its tooltip opens leftwards. */}
            {tile(i > 0 && i === tiles.length - 1 ? "right" : "left")}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A card with a header bar, for the wide part (recent changes). */
function Panel({ title, subtitle, info, icon: Icon, children }: { title: string; subtitle?: string; info?: string; icon: IconType; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center gap-2.5 border-b border-gray-100 px-5 py-3">
        <Icon aria-hidden="true" className="h-5 w-5 text-gray-400" />
        <div>
          <div className="flex items-center gap-1.5">
            <h2 className="text-sm font-semibold text-gray-700">{title}</h2>
            {info && <InfoTip text={info} label={title} />}
          </div>
          {subtitle && <p className="text-xs text-gray-500">{subtitle}</p>}
        </div>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

// ---- Users -------------------------------------------------------------------------------------------------------------

const USERS_TILE = {
  icon: UsersIcon,
  iconClass: "bg-sky-50 text-sky-600",
  title: "Users",
  info: "Every user Keycloak returns for this console (up to 1000). Active users can sign in. 'Needs attention' lists users whose invitation, password reset or email verification hasn't been completed.",
};

function UsersTile({ people, tipAlign }: { people: Dashboard["people"]; tipAlign?: "left" | "right" }) {
  const needing = ATTENTION_ORDER.filter((a) => people.attention[a] > 0);
  const total = people.capped ? "1000+" : String(people.total);
  return (
    <Tile
      {...USERS_TILE}
      tipAlign={tipAlign}
      value={
        <HoverLink to="/users" aria-label={`${total} total`}>
          {total}
        </HoverLink>
      }
      context={
        <>
          <HoverLink to="/users?status=ACTIVE" className="font-semibold text-green-600">
            {people.active} active
          </HoverLink>
          <span className="text-gray-400"> · </span>
          <HoverLink to="/users?status=INACTIVE" className="font-semibold text-gray-500">
            {people.inactive} inactive
          </HoverLink>
        </>
      }
      note={people.capped ? "The counts cover the first 1000 users Keycloak returned; there are more." : undefined}
    >
      {needing.length > 0 && (
        <Notice title="Needs attention" hint="Select a line to see those users.">
          {needing.map((a) => (
            <li key={a}>
              <HoverLink to={`/users?attention=${a}`} className="text-blue-700">
                {people.attention[a]} {ATTENTION[a].label.toLowerCase()}
              </HoverLink>
            </li>
          ))}
        </Notice>
      )}
    </Tile>
  );
}

// ---- Roles -------------------------------------------------------------------------------------------------------------

const ROLES_TILE = {
  icon: ShieldCheckIcon,
  iconClass: "bg-violet-50 text-violet-600",
  title: "Roles",
  info: "Console roles. 'Can't open the console' means a role has an admin tab but no gateway permission for GET /admin/v1/me, so the users holding it are refused at the first call.",
};

function RolesTile({ roles, tipAlign }: { roles: Dashboard["roles"]; tipAlign?: "left" | "right" }) {
  return (
    <Tile
      {...ROLES_TILE}
      tipAlign={tipAlign}
      value={
        <HoverLink to="/roles" aria-label={`${roles.total} console ${roles.total === 1 ? "role" : "roles"}`}>
          {roles.total}
        </HoverLink>
      }
      context={roles.total === 1 ? "console role" : "console roles"}
    >
      {roles.missingConsoleRule === null ? (
        <Notice tone="info" title="Console access not checked" hint="The database can't be read, so the console-access check couldn't be run." />
      ) : (
        roles.missingConsoleRule.length > 0 && (
          <Notice
            title="Can't open the console"
            hint={
              <>
                Their users are refused at sign-in. Add <code>GET /admin/v1/me</code> on the role's Permissions tab.
              </>
            }
          >
            {roles.missingConsoleRule.map((r) => (
              <li key={r.id}>
                <HoverLink to={`/roles/${r.id}/permissions`} title={r.displayName} className="font-mono text-blue-700">
                  {r.name}
                </HoverLink>
              </li>
            ))}
          </Notice>
        )
      )}
      {roles.withoutMembers.length > 0 && (
        <Notice tone="info" title="No members" hint="Nobody holds these roles yet.">
          {roles.withoutMembers.map((r) => (
            <li key={r.id}>
              <HoverLink to={`/roles/${r.id}`} title={r.displayName} className="font-mono text-blue-700">
                {r.name}
              </HoverLink>
            </li>
          ))}
        </Notice>
      )}
    </Tile>
  );
}

// ---- Protocols ---------------------------------------------------------------------------------------------------------

const PROTOCOLS_TILE = {
  icon: DocumentTextIcon,
  iconClass: "bg-emerald-50 text-emerald-600",
  title: "Protocols",
  info: "Protocols loaded in the protocol service: the total, and how many are active or retired (counted over the newest 200). More than one ACTIVE version of the same protocol means patients are enrolled on both; retire the one you don't want.",
};

/** A URL that may wrap after any "/", so a long one breaks between its parts and not in the middle of a word. */
function breakableUrl(url: string): ReactNode {
  return url.split("/").map((part, i) => (
    <Fragment key={i}>
      {i > 0 && (
        <>
          /<wbr />
        </>
      )}
      {part}
    </Fragment>
  ));
}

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

function ProtocolsTile({ tipAlign }: { tipAlign?: "left" | "right" }) {
  const protocols = useHomeProtocols(true);
  if (protocols.isLoading) return <Tile {...PROTOCOLS_TILE} tipAlign={tipAlign} loading value={null} />;
  if (protocols.error) {
    const failure = classifyProtocolError(protocols.error, "load");
    return (
      <Tile {...PROTOCOLS_TILE} tipAlign={tipAlign} value={null}>
        <p role="alert" className="text-sm text-red-700">
          {failure.message}
        </p>
        {failure.kind === "unavailable" && (
          <button
            type="button"
            onClick={() => protocols.refetch()}
            className="rounded-md border border-gray-300 px-3 py-1 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Retry
          </button>
        )}
      </Tile>
    );
  }
  const page = protocols.data!;
  const active = page.items.filter((p) => p.status === "ACTIVE").length;
  const retired = page.items.filter((p) => p.status === "RETIRED").length;
  return (
    <Tile
      {...PROTOCOLS_TILE}
      tipAlign={tipAlign}
      value={
        <HoverLink to="/protocols" aria-label={`${page.total} total`}>
          {page.total}
        </HoverLink>
      }
      context={
        <>
          <HoverLink to="/protocols" className="font-semibold text-green-600">
            {active} active
          </HoverLink>
          <span className="text-gray-400"> · </span>
          <HoverLink to="/protocols" className="font-semibold text-gray-500">
            {retired} retired
          </HoverLink>
        </>
      }
      note={
        page.total > page.items.length
          ? `Counts cover the newest ${HOME_PROTOCOL_PAGE_SIZE} of ${page.total} protocols.`
          : undefined
      }
    >
      {duplicateActive(page.items).map(([url, versions]) => (
        <Notice
          key={url}
          title={`${versions.length} active versions of one protocol`}
          hint="Patients are enrolled on each. Retire the one you don't want."
        >
          <li className="break-words font-mono text-xs">{breakableUrl(url)}</li>
          <li>
            {versions.map((v, i) => (
              <span key={v.id}>
                {i > 0 && ", "}
                <HoverLink to={`/protocols/${v.id}`} className="text-blue-700">
                  {v.version}
                </HoverLink>
              </span>
            ))}
          </li>
        </Notice>
      ))}
    </Tile>
  );
}

// ---- Recent changes ----------------------------------------------------------------------------------------------------

/** What to call a change that has no signed-in person behind it (a script, such as the first-admin bootstrap). */
const SYSTEM_ACTOR = "System (script)";

const TH = "px-4 py-2 font-medium";

function entityPath(entityType: string, entityId: string): string | null {
  if (entityType === "USER") return `/users/${entityId}`;
  if (entityType === "ROLE") return `/roles/${entityId}`;
  return null;
}

/** The date and time in full, with how long ago under it, so a reader never has to work out "yesterday". */
function DateTime({ iso }: { iso: string }) {
  const date = new Date(iso);
  return (
    <>
      <div className="whitespace-nowrap text-gray-800">{format(date, "dd MMM yyyy, HH:mm")}</div>
      <div className="whitespace-nowrap text-xs text-gray-500">{formatDistanceToNow(date, { addSuffix: true })}</div>
    </>
  );
}

/** The user or role a change was about: its name, a link while it still exists. */
function Which({ change }: { change: RecentChange }) {
  const text = change.entityLabel ?? change.entityId.slice(0, 8);
  const path = entityPath(change.entityType, change.entityId);
  return path ? (
    <HoverLink to={path} className="text-blue-700">
      {text}
    </HoverLink>
  ) : (
    <span>{text}</span>
  );
}

function FailedRow({ change }: { change: FailedChange }) {
  return (
    <tr className="border-t border-amber-100 align-top">
      <td className="px-4 py-2">
        <div className="font-medium text-amber-900">{failedOperationLabel(change.operation)}</div>
        {change.reason && <div className="max-w-xs break-words text-xs text-gray-600">{change.reason}</div>}
      </td>
      <td className="px-4 py-2 font-mono text-xs text-gray-800">{change.username ?? change.entityId.slice(0, 8)}</td>
      <td className="px-4 py-2 text-gray-700">{change.actorUsername || SYSTEM_ACTOR}</td>
      <td className="px-4 py-2">
        <DateTime iso={change.createdAt} />
      </td>
      <td className="px-4 py-2">
        {change.personExists ? (
          <HoverLink to={`/users/${change.entityId}`} title="Check this user — Keycloak may not match what was asked" className="text-blue-700">
            Open user
          </HoverLink>
        ) : (
          <span className="text-gray-600">
            Account removed —{" "}
            <HoverLink to="/users/new" className="text-blue-700">
              Create again
            </HoverLink>
          </span>
        )}
      </td>
    </tr>
  );
}

function FailedChanges({ activity }: { activity: Dashboard["activity"] }) {
  const [open, setOpen] = useState(false);
  const count = activity.failedLast30Days ?? 0;
  if (count === 0) return null;
  const listed = activity.failed ?? [];
  return (
    <div className={`mb-4 px-3 py-2.5 ${WARN_BOX}`}>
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
          <div className="mt-2 overflow-x-auto rounded-lg border border-amber-200 bg-white">
            <table aria-label="Failed changes" className="w-full text-left text-sm">
              <thead className="bg-amber-50 text-xs uppercase text-amber-900">
                <tr>
                  <th className={TH}>What failed</th>
                  <th className={TH}>User</th>
                  <th className={TH}>Changed by</th>
                  <th className={TH}>Date &amp; time</th>
                  <th className={TH}>Next step</th>
                </tr>
              </thead>
              <tbody>
                {listed.map((f) => (
                  <FailedRow key={f.id} change={f} />
                ))}
              </tbody>
            </table>
          </div>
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

function RecentChangesPanel({ activity, databaseDown }: { activity: Dashboard["activity"]; databaseDown: boolean }) {
  return (
    <Panel title="Recent changes" subtitle="The last 10 changes made in this console" icon={ClockIcon}>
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
            <div className="overflow-x-auto rounded-lg border border-gray-200">
              <table aria-label="Recent changes" className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className={TH}>Action</th>
                    <th className={TH}>Applies to</th>
                    <th className={TH}>Changed by</th>
                    <th className={TH}>Date &amp; time</th>
                  </tr>
                </thead>
                <tbody>
                  {activity.recent.map((c) => (
                    <tr key={c.id} className="border-t border-gray-100 align-top">
                      <td className="px-4 py-2 font-medium text-gray-800">{auditActionLabel(c.action)}</td>
                      <td className="px-4 py-2">
                        <Which change={c} />
                      </td>
                      <td className="px-4 py-2 text-gray-700">{c.actorUsername || SYSTEM_ACTOR}</td>
                      <td className="px-4 py-2">
                        <DateTime iso={c.createdAt} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

// ---- The page ----------------------------------------------------------------------------------------------------------

function SummaryProblem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (error instanceof ApiError && error.status === 403) {
    return <InlineForbidden message="You can't view the summary." />;
  }
  const keycloakDown = error instanceof ApiError && error.code === "KEYCLOAK_SYNC_FAILED";
  return (
    <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
      <span>
        {keycloakDown ? "Keycloak can't be reached — users and roles can't be shown right now." : "Couldn't load the summary."}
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
  const loading = dashboard.isLoading;
  const databaseDown = data?.checks.database === "DOWN";

  function refresh() {
    if (showSummary) void dashboard.refetch();
    if (showProtocols) void protocols.refetch();
  }

  const tiles: ((tipAlign: "left" | "right") => ReactNode)[] = [];
  if (showSummary && data) {
    tiles.push((a) => <UsersTile people={data.people} tipAlign={a} />, (a) => <RolesTile roles={data.roles} tipAlign={a} />);
  }
  if (showSummary && !data && loading) {
    tiles.push(
      (a) => <Tile {...USERS_TILE} tipAlign={a} loading value={null} />,
      (a) => <Tile {...ROLES_TILE} tipAlign={a} loading value={null} />,
    );
  }
  if (showProtocols) tiles.push((a) => <ProtocolsTile tipAlign={a} />);

  return (
    <div>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Home</h1>
          <p className="mt-1 text-sm text-gray-500">The state of the console, what needs attention, and what changed recently</p>
        </div>
        <div className="flex items-center gap-3 text-sm text-gray-500">
          {data && <span title={exact(data.generatedAt)}>updated {format(new Date(data.generatedAt), "HH:mm")}</span>}
          <button
            type="button"
            onClick={refresh}
            disabled={dashboard.isFetching || protocols.isFetching}
            className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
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

      {tiles.length > 0 && (
        <>
          <SectionLabel>Overview</SectionLabel>
          <TileCard tiles={tiles} />
        </>
      )}

      {showSummary && (data || loading) && (
        <>
          <SectionLabel>Activity</SectionLabel>
          {data ? (
            <RecentChangesPanel activity={data.activity} databaseDown={databaseDown} />
          ) : (
            <Panel title="Recent changes" icon={ClockIcon}>
              <p className="text-sm text-gray-400">Loading…</p>
            </Panel>
          )}
        </>
      )}

      {!showSummary && !showProtocols && (
        <p className="text-sm text-gray-600">Nothing to summarise for your tabs — use the sidebar.</p>
      )}
    </div>
  );
}
