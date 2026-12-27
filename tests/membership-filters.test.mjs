import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { filterMemberships, selectedOptions } = loadTypeScript(
  new URL("../features/tenants/lib/membership-filters.ts", import.meta.url),
);

const members = [
  {
    id: 1,
    display_name: "中村",
    department: "企画",
    email: "a@example.test",
    role_key: "tenant_owner",
    status: "active",
  },
  {
    id: 2,
    display_name: "佐藤",
    position: "企画",
    email: "b@example.test",
    role_key: "tenant_admin",
    status: "active",
  },
  {
    id: 3,
    display_name: "林",
    department: "企画",
    role_key: "tenant_member",
    status: "active",
  },
  {
    id: 4,
    display_name: "山田",
    department: "企画",
    role_key: "tenant_admin",
    status: "suspended",
  },
];
const fields = { query: "", roles: [], statuses: [], organizations: [] };

test("membership filters union roles, intersect fields and ignore unsupported URL values", () => {
  const roles = selectedOptions(
    "tenant_admin,unknown,tenant_owner,tenant_admin",
    {
      tenant_owner: "所有者",
      tenant_admin: "管理者",
      tenant_member: "メンバー",
    },
  );
  assert.deepEqual(roles, ["tenant_owner", "tenant_admin"]);
  assert.deepEqual(
    filterMemberships(members, {
      ...fields,
      roles,
      query: " 企画 ",
      statuses: ["active"],
    }).map((x) => x.id),
    [1, 2],
  );
  assert.deepEqual(
    filterMemberships(members, { ...fields, query: "A@EXAMPLE" }),
    [members[0]],
  );
  assert.deepEqual(filterMemberships(members, fields), members);
});

test("organization and membership status are separate and hidden identifiers cannot be searched", () => {
  const list = members.map((member, i) => ({
    ...member,
    tenant_name: "組織" + i,
    tenant_slug: "hidden",
    tenant_status: i === 1 || i === 3 ? "suspended" : "active",
  }));
  const selected = {
    ...fields,
    statuses: ["active"],
    organizations: ["suspended"],
  };
  assert.deepEqual(filterMemberships(list, { ...selected, query: "組織" }), [
    list[1],
  ]);
  for (const query of ["hidden", "example.test"])
    assert.deepEqual(filterMemberships(list, { ...fields, query }), []);
});
