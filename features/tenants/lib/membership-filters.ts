import type {
  SystemUserMembershipRead,
  TenantMemberRead,
} from "@/lib/api/generated/model";

type Membership = TenantMemberRead | SystemUserMembershipRead;
type Fields = {
  query: string;
  roles: string[];
  statuses: string[];
  organizations: string[];
};

export function selectedOptions(raw: string, choices: Record<string, string>) {
  const keys = new Set(raw.split(","));
  return Object.keys(choices).filter((key) => keys.has(key));
}

export function filterMemberships<T extends Membership>(
  rows: readonly T[],
  { query, roles, statuses, organizations }: Fields,
) {
  const search = query.trim().toLowerCase();
  return rows.filter((row) => {
    if (roles.length && !roles.includes(row.role_key)) return false;
    if (statuses.length && !statuses.includes(row.status)) return false;
    if (
      "tenant_status" in row &&
      organizations.length &&
      !organizations.includes(row.tenant_status)
    )
      return false;
    // Only fields displayed in this view are searchable.
    return (
      !search ||
      [
        row.display_name,
        row.department,
        row.position,
        "tenant_name" in row ? row.tenant_name : row.email,
      ].some((value) => value?.toLowerCase().includes(search))
    );
  });
}
