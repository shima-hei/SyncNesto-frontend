"use client";

import { UserAvatar } from "@/components/shared/display/user-avatar";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { TableDetailLink } from "@/components/shared/tables/table-detail-link";
import type { useListReturnLinks } from "@/hooks/use-list-return-links";
import { TableListSkeleton } from "@/components/shared/tables/table-list-skeleton";
import { Badge } from "@/components/ui/badge";
import type { GridColumns } from "@/hooks/use-grid-column-preferences";
import type { UserListItem } from "@/lib/api/generated/model";
import { getUserTypeLabel } from "../../constants/user-types";
import { UserSystemRoles } from "../shared/user-system-roles";

type Column =
  "name" | "type" | "department" | "position" | "roles" | "status" | "login";
const columns: GridColumns<Column> = {
  name: { label: "ユーザー", width: 280, required: true },
  type: { label: "区分", width: 92 },
  department: { label: "部署", width: 142 },
  position: { label: "役職", width: 134 },
  roles: { label: "システム運営の役割", width: 192 },
  status: { label: "状態", width: 100 },
  login: { label: "最終ログイン", width: 168 },
};

function userText(user: UserListItem, column: Column) {
  switch (column) {
    case "name":
      return [user.name, user.email].join(" ");
    case "type":
      return getUserTypeLabel(user.user_type);
    case "department":
      return user.department ?? "-";
    case "position":
      return user.position ?? "-";
    case "roles":
      return user.system_roles?.map((role) => role.name).join("、") || "-";
    case "status":
      return user.is_active ? "有効" : "全体停止";
    case "login":
      return formatLastLoginAt(user.last_login_at);
  }
}

type UsersTableProps = {
  users: UserListItem[];
  to: (href: string) => string;
  returnLink: ReturnType<typeof useListReturnLinks>;
  isLoading: boolean;
  emptyMessage: string;
};

export function UsersTable({
  users,
  to,
  returnLink,
  isLoading,
  emptyMessage,
}: UsersTableProps) {
  const href = (user: UserListItem) => to(`/system/users/${user.id}`);
  if (isLoading) {
    return <TableListSkeleton avatar widths={["w-40", "w-56", "w-14"]} />;
  }

  return (
    <EntityListTable<UserListItem, Column>
      projectId="system"
      preference="users"
      label="ユーザー一覧"
      columns={columns}
      identifier="name"
      title="name"
      pinnable="type"
      rows={users}
      getHref={href}
      getRowProps={(user) => ({
        onRowNavigate: returnLink(`user-${user.id}`).onNavigate,
      })}
      onNavigate={(user) => returnLink(`user-${user.id}`).onNavigate()}
      localOrder={{
        scope: "page",
        fields: [
          { key: "name", read: (row) => row.name },
          { key: "type", read: (row) => userText(row, "type") },
          { key: "department", read: (row) => row.department ?? "" },
          { key: "position", read: (row) => row.position ?? "" },
          { key: "roles", read: (row) => userText(row, "roles") },
          { key: "status", read: (row) => userText(row, "status") },
          {
            key: "login",
            read: (row) =>
              row.last_login_at ? Date.parse(row.last_login_at) : 0,
          },
        ],
      }}
      clipboardValue={userText}
      renderCell={(user, column) => {
        switch (column) {
          case "name":
            return (
              <TableDetailLink
                href={href(user)}
                {...returnLink(`user-${user.id}`)}
                label={user.name}
                secondary={user.email}
                className="w-full max-w-full"
                leading={
                  <UserAvatar
                    name={user.name}
                    src={user.avatar_url}
                    decorative
                  />
                }
              />
            );
          case "type":
            return <Badge variant="outline">{userText(user, column)}</Badge>;
          case "roles":
            return <UserSystemRoles roles={user.system_roles} />;
          case "status":
            return (
              <Badge variant={user.is_active ? "secondary" : "outline"}>
                {userText(user, column)}
              </Badge>
            );
          default:
            return (
              <span className="block truncate" title={userText(user, column)}>
                {userText(user, column)}
              </span>
            );
        }
      }}
      emptyMessage={emptyMessage}
    />
  );
}

const formatLastLoginAt = (lastLoginAt?: string | null) => {
  if (!lastLoginAt) {
    return "-";
  }

  return new Intl.DateTimeFormat("ja-JP", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(lastLoginAt));
};
