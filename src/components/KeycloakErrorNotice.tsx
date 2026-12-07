// The ONE shared component for KEYCLOAK_ERROR — reused on the user-create form (F-11), every user
// edit/status/role change, and a role's Menus and Permissions tabs (F-14). Never a generic toast (F-05).
// A KEYCLOAK_ERROR always means nothing was saved, so the only advice is to try again.
export function KeycloakErrorNotice() {
  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <p className="font-medium">A call to Keycloak failed — nothing was saved.</p>
      <p className="mt-1 text-amber-800">No changes were applied. Check that Keycloak is reachable, then try again.</p>
    </div>
  );
}
