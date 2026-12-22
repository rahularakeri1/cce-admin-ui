import { useState } from "react";
import { useParams } from "react-router-dom";
import { LockClosedIcon } from "@heroicons/react/24/outline";
import { ApiError } from "../api/client";
import type { OtherRule, RoleAccess } from "../api/roles";
import { InlineForbidden } from "../components/InlineForbidden";
import { KeycloakErrorNotice } from "../components/KeycloakErrorNotice";
import { useRoleAccess, useSaveRoleAccess } from "../hooks/useRoleAccess";
import { useRole } from "../hooks/useRoles";
import {
  ACCESS_FOOTER_NOTE,
  ALL_SCREEN_KEYS,
  normalizeScreenKeys,
  PROTOCOLS_KEY,
  SCREEN_CATALOG,
  SCREEN_GROUPS,
  screenLabel,
  type Screen,
} from "../lib/screenCatalog";

const ruleId = (r: { httpMethod: string; uriPattern: string }) => `${r.httpMethod} ${r.uriPattern}`;

function sameSet(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((x) => b.includes(x));
}

type Status = "Allowed" | "Not allowed" | "Partly allowed";

function StatusCell({ status }: { status: Status }) {
  const style =
    status === "Allowed" ? "text-green-700" : status === "Partly allowed" ? "text-amber-700" : "text-gray-500";
  const mark = status === "Allowed" ? "●" : status === "Partly allowed" ? "◐" : "○";
  return (
    <span className={`whitespace-nowrap text-xs font-medium ${style}`}>
      <span aria-hidden="true">{mark} </span>
      {status}
    </span>
  );
}

function SaveErrorNotice({ error }: { error: ApiError }) {
  if (error.status === 403) return <InlineForbidden message="You can't change this role's access." />;
  if (error.code === "KEYCLOAK_ERROR") return <KeycloakErrorNotice />;
  const messages: Record<string, string> = {
    SYSTEM_ROLE_IMMUTABLE: "This is a system role and can't be changed.",
    ADMIN_MENU_SUPER_ADMIN_ONLY: "Users and Roles can only be given to Super Admin.",
    ROLE_IN_USE: "Users still hold this role. Reassign them first, then try again.",
    SCREEN_NOT_FOUND: "The service doesn't know one of these screens, so nothing was saved. Reload the page and try again.",
  };
  return (
    <p role="alert" className="mt-3 text-sm text-red-700">
      {messages[error.code] ?? error.message}
    </p>
  );
}

export default function RoleAccessTab() {
  const { id = "" } = useParams();
  const { data: role } = useRole(id);
  const access = useRoleAccess(id);
  const save = useSaveRoleAccess(id);
  // null = no local edits yet; the boxes then mirror what the server last returned.
  const [draft, setDraft] = useState<Set<string> | null>(null);
  const [removed, setRemoved] = useState<Set<string>>(new Set());

  if (access.isLoading) return <p className="text-sm text-gray-500">Loading access…</p>;
  const failure = access.error;
  if (failure instanceof ApiError && failure.status === 403) return <InlineForbidden message="You can't view this role's access." />;
  if (failure || !access.data)
    return <p role="alert" className="text-sm text-red-700">Could not load access — try reloading.</p>;

  const data: RoleAccess = access.data;
  const isSystem = role?.isSystem ?? false;
  const serverKeys = normalizeScreenKeys(data.screenKeys);
  const selected = new Set(draft ?? serverKeys);
  const selectedKeys = normalizeScreenKeys(isSystem ? ALL_SCREEN_KEYS : selected);
  const removeRules = data.otherRules.filter((r) => removed.has(ruleId(r)));
  const changed = !isSystem && (!sameSet(selectedKeys, serverKeys) || removeRules.length > 0);
  const saveError = save.error instanceof ApiError ? save.error : null;
  const incompleteLabels = data.incomplete.map(screenLabel);

  function setKeys(next: Set<string>) {
    setDraft(next);
  }

  function toggleScreen(screen: Screen) {
    const next = new Set(selected);
    if (next.has(screen.key)) {
      next.delete(screen.key);
      screen.actions?.forEach((a) => next.delete(a.key)); // unticking the screen clears its actions
    } else {
      next.add(screen.key);
      screen.actions?.filter((a) => a.implied).forEach((a) => next.add(a.key));
    }
    setKeys(next);
  }

  function toggleAction(screen: Screen, actionKey: string) {
    const next = new Set(selected);
    if (next.has(actionKey)) {
      next.delete(actionKey);
    } else {
      next.add(actionKey); // ticking an action ticks its screen
      next.add(screen.key);
      screen.actions?.filter((a) => a.implied).forEach((a) => next.add(a.key));
    }
    setKeys(next);
  }

  function onSave(keys: string[], remove: OtherRule[]) {
    save.mutate(
      { screenKeys: keys, removeRules: remove.map(({ httpMethod, uriPattern }) => ({ httpMethod, uriPattern })) },
      {
        onSuccess: () => {
          setDraft(null);
          setRemoved(new Set());
        },
      },
    );
  }

  const added = selectedKeys.filter((k) => !serverKeys.includes(k) && !k.endsWith(":view"));
  const dropped = serverKeys.filter((k) => !selectedKeys.includes(k) && !k.endsWith(":view"));
  const summary = [
    ...added.map((k) => `+ ${screenLabel(k)}`),
    ...dropped.map((k) => `− ${screenLabel(k)}`),
    ...(removeRules.length > 0 ? [`− ${removeRules.length} other API rule${removeRules.length === 1 ? "" : "s"}`] : []),
  ];

  return (
    <div>
      <p className="mb-3 text-sm text-gray-600">
        One tick per screen. It shows the screen in the sidebar and allows everything the screen needs, so there are no API rows to check.
      </p>

      {isSystem && (
        <p className="mb-3 rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
          Super Admin holds every screen, so nothing here can be changed.
        </p>
      )}

      {data.outOfStep && !isSystem && (
        <div role="alert" className="mb-3 flex flex-wrap items-center gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span>⚠ Data access is not in step with this role's screens.</span>
          <button
            type="button"
            onClick={() => onSave(serverKeys, [])}
            disabled={save.isPending}
            className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
          >
            Repair
          </button>
        </div>
      )}

      {incompleteLabels.length > 0 && !isSystem && (
        <p className="mb-3 text-sm text-amber-800">Save will complete data access for: {incompleteLabels.join(", ")}</p>
      )}

      <div className="space-y-4">
        {SCREEN_GROUPS.map(({ group, title }) => (
          <section key={group} aria-labelledby={`access-${group}`} className="rounded-md border border-gray-200 bg-white p-4">
            <h2 id={`access-${group}`} className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
              {title}
            </h2>
            <ul className="space-y-2">
              {SCREEN_CATALOG.filter((s) => s.group === group).map((screen) => {
                const onServer = serverKeys.includes(screen.key) || isSystem;
                const status: Status = !onServer ? "Not allowed" : data.incomplete.includes(screen.key) ? "Partly allowed" : "Allowed";
                const notes = [screen.hasMenu ? null : "no menu: data only", screen.hint].filter(Boolean).join(" · ");
                if (screen.locked) {
                  return (
                    <li key={screen.key} className="flex flex-wrap items-center gap-3 text-sm text-gray-500">
                      <LockClosedIcon className="h-4 w-4" aria-hidden="true" />
                      <span className="text-gray-800">{screen.label}</span>
                      <span className="text-xs">
                        {isSystem ? "Super Admin holds this screen" : "Super Admin only: cannot be given to this role"}
                      </span>
                    </li>
                  );
                }
                const checked = isSystem || selected.has(screen.key);
                return (
                  <li key={screen.key}>
                    <div className="flex flex-wrap items-center gap-3 text-sm text-gray-800">
                      <label className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleScreen(screen)}
                          disabled={isSystem || save.isPending}
                        />
                        <span>{screen.label}</span>
                      </label>
                      {notes && <span className="text-xs text-gray-500">{notes}</span>}
                      <span className="ml-auto">
                        <StatusCell status={status} />
                      </span>
                    </div>
                    {screen.actions && (
                      <div className="ml-7 mt-1 flex flex-wrap gap-4 text-sm text-gray-700">
                        {screen.actions.map((action) => (
                          <label key={action.key} className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={isSystem || (action.implied ? selected.has(PROTOCOLS_KEY) : selected.has(action.key))}
                              onChange={() => toggleAction(screen, action.key)}
                              disabled={isSystem || action.implied || save.isPending}
                            />
                            {action.label}
                          </label>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        {data.otherRules.length > 0 && (
          <section aria-labelledby="access-other" className="rounded-md border border-gray-200 bg-white p-4">
            <h2 id="access-other" className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
              Other API rules <span className="font-normal normal-case">(kept as they are)</span>
            </h2>
            <ul className="space-y-1">
              {data.otherRules.map((rule) => {
                const gone = removed.has(ruleId(rule));
                return (
                  <li key={ruleId(rule)} className="flex items-center gap-3 text-sm">
                    <span className={`font-mono text-xs ${gone ? "text-gray-400 line-through" : "text-gray-800"}`}>
                      <span className="mr-2 inline-block w-14">{rule.httpMethod}</span>
                      {rule.uriPattern}
                    </span>
                    {!isSystem && (
                      <button
                        type="button"
                        disabled={save.isPending}
                        onClick={() => {
                          const next = new Set(removed);
                          if (gone) next.delete(ruleId(rule));
                          else next.add(ruleId(rule));
                          setRemoved(next);
                        }}
                        aria-label={`${gone ? "Keep" : "Remove"} ${ruleId(rule)}`}
                        className="ml-auto text-xs font-medium text-red-700 hover:underline disabled:opacity-50"
                      >
                        {gone ? "Undo" : "Remove"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      {saveError && <SaveErrorNotice error={saveError} />}

      {!isSystem && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onSave(selectedKeys, removeRules)}
            disabled={!changed || save.isPending}
            className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {save.isPending ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(null);
              setRemoved(new Set());
              save.reset();
            }}
            disabled={!changed || save.isPending}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          {changed && <p className="text-sm text-gray-700">Changes: {summary.join(", ")}</p>}
        </div>
      )}
      <p className="mt-3 text-xs text-gray-500">{ACCESS_FOOTER_NOTE}</p>
    </div>
  );
}
