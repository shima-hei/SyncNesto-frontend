import { UserAvatar } from "@/components/shared/display/user-avatar";
import { ClickableTableRow } from "@/components/shared/tables/clickable-table-row";
import { TableDetailLink } from "@/components/shared/tables/table-detail-link";
import { TableEmptyRow } from "@/components/shared/tables/table-empty-row";
import { TableListSkeleton } from "@/components/shared/tables/table-list-skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { UserListItem } from "@/lib/api/generated/model";

import { getUserTypeLabel } from "../../constants/user-types";
import { UserSystemRoles } from "../shared/user-system-roles";

type UsersTableProps = {
  users: UserListItem[];
  isLoading: boolean;
  emptyMessage: string;
};

export function UsersTable({
  users,
  isLoading,
  emptyMessage,
}: UsersTableProps) {
  if (isLoading) {
    return <TableListSkeleton avatar widths={["w-40", "w-56", "w-14"]} />;
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>ユーザー</TableHead>
          <TableHead>区分</TableHead>
          <TableHead>部署</TableHead>
          <TableHead>役職</TableHead>
          <TableHead>システム運営の役割</TableHead>
          <TableHead>状態</TableHead>
          <TableHead>最終ログイン</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.length ? (
          users.map((user) => (
            <ClickableTableRow
              key={user.id}
              href={`/system/users/${user.id}`}
              hasDetailLink
            >
              <TableCell>
                <TableDetailLink
                  href={`/system/users/${user.id}`}
                  label={user.name}
                  secondary={user.email}
                  leading={
                    <UserAvatar
                      name={user.name}
                      src={user.avatar_url}
                      decorative
                    />
                  }
                />
              </TableCell>
              <TableCell>
                <Badge variant="outline">
                  {getUserTypeLabel(user.user_type)}
                </Badge>
              </TableCell>
              <TableCell>
                <span
                  className="block max-w-48 truncate"
                  title={user.department ?? undefined}
                >
                  {user.department ?? "-"}
                </span>
              </TableCell>
              <TableCell>
                <span
                  className="block max-w-48 truncate"
                  title={user.position ?? undefined}
                >
                  {user.position ?? "-"}
                </span>
              </TableCell>
              <TableCell>
                <UserSystemRoles roles={user.system_roles} />
              </TableCell>
              <TableCell>
                <Badge variant={user.is_active ? "secondary" : "outline"}>
                  {user.is_active ? "有効" : "全体停止"}
                </Badge>
              </TableCell>
              <TableCell>{formatLastLoginAt(user.last_login_at)}</TableCell>
            </ClickableTableRow>
          ))
        ) : (
          <TableEmptyRow colSpan={7} message={emptyMessage} />
        )}
      </TableBody>
    </Table>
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
