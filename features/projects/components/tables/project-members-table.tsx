"use client";

import { UserDisplay } from "@/components/shared/display/user-avatar";

import { useState } from "react";
import { Trash2Icon } from "lucide-react";

import { ResourceDeleteDialog } from "@/components/shared/dialogs/resource-delete-dialog";
import { TableListSkeleton } from "@/components/shared/tables/table-list-skeleton";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { listColumns } from "@/components/shared/grids/list-columns";
import type { ProjectMemberRead, UserSummary } from "@/lib/api/generated/model";

import { PROJECT_ROLE_KEYS } from "@/features/auth/constants/roles";
import {
  PROJECT_ROLE_OPTIONS,
  getProjectRoleLabel,
} from "../../constants/project-roles";

type ProjectMemberDisplayUser = Pick<
  UserSummary,
  "id" | "name" | "email" | "avatar_url"
>;

type ProjectMembersTableProps = {
  projectId: number;
  members: ProjectMemberRead[];
  users: ProjectMemberDisplayUser[];
  isLoading: boolean;
  isUpdatePending: boolean;
  isRemovePending: boolean;
  canManageMembers?: boolean;
  currentUserId?: number | null;
  projectAdminCount?: number;
  onUpdateRole?: (
    member: ProjectMemberRead,
    roleKey: string,
  ) => Promise<unknown>;
  onRemove?: (userId: number) => Promise<void>;
};

export function ProjectMembersTable({
  projectId,
  members,
  users,
  isLoading,
  isUpdatePending,
  isRemovePending,
  canManageMembers = true,
  currentUserId = null,
  projectAdminCount = 0,
  onUpdateRole,
  onRemove,
}: ProjectMembersTableProps) {
  const [removeTarget, setRemoveTarget] = useState<ProjectMemberRead | null>(
    null,
  );

  if (isLoading) {
    return (
      <TableListSkeleton
        rows={4}
        widths={
          canManageMembers ? ["w-40", "w-56", "w-52", "w-20"] : ["w-40", "w-40"]
        }
      />
    );
  }

  const byUser = new Map(users.map((user) => [user.id, user]));
  return (
    <>
      <EntityListTable
        projectId={projectId}
        preference="project-members"
        label="参加メンバー"
        identifier="user"
        title="user"
        pinnable="role"
        rows={members.map((member) => ({
          id: member.id,
          member,
          user: byUser.get(member.user_id),
        }))}
        {...listColumns<
          {
            id: number;
            member: ProjectMemberRead;
            user?: ProjectMemberDisplayUser;
          },
          "user" | "role"
        >("all", {
          user: {
            label: "ユーザー",
            width: 302,
            required: true,
            text: ({ user }) =>
              [user?.name ?? "ユーザー情報なし", user?.email]
                .filter(Boolean)
                .join(" "),
            render: ({ user }) => (
              <div className="flex min-w-0 flex-col">
                <UserDisplay
                  name={user?.name}
                  src={user?.avatar_url}
                  emptyLabel="ユーザー情報なし"
                  truncate
                />
                {user?.email ? (
                  <span
                    title={user.email}
                    className="truncate ps-[1.875rem] text-xs text-muted-foreground"
                  >
                    {user.email}
                  </span>
                ) : null}
              </div>
            ),
          },
          role: {
            label: "プロジェクト内の役割",
            width: 332,
            required: true,
            text: ({ member }) => getProjectRoleLabel(member.role.key),
            render: ({ member }) =>
              canManageMembers ? (
                <ProjectMemberRole
                  key={`${member.id}-${member.role.key}-${member.version}`}
                  member={member}
                  projectAdminCount={projectAdminCount}
                  isUpdatePending={isUpdatePending}
                  onUpdateRole={onUpdateRole}
                />
              ) : (
                <span className="whitespace-normal">
                  {getProjectRoleLabel(member.role.key)}
                </span>
              ),
          },
        })}
        actionWidth={105}
        rowActions={
          canManageMembers
            ? ({ member }) => (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={
                    member.user_id === currentUserId ||
                    isLastAdmin(member, projectAdminCount)
                  }
                  onClick={() => setRemoveTarget(member)}
                >
                  <Trash2Icon data-icon="inline-start" />
                  削除
                </Button>
              )
            : undefined
        }
        emptyMessage="プロジェクトメンバーが登録されていません。"
      />

      {canManageMembers ? (
        <ResourceDeleteDialog
          open={Boolean(removeTarget)}
          onOpenChange={(open) => !open && setRemoveTarget(null)}
          resourceName="メンバー"
          description="削除したメンバーは再度追加できます。"
          isPending={isRemovePending}
          onConfirm={async () => {
            if (!removeTarget || !onRemove) {
              return;
            }

            await onRemove(removeTarget.user_id);
            setRemoveTarget(null);
          }}
        />
      ) : null}
    </>
  );
}

function isLastAdmin(member: ProjectMemberRead, adminCount: number) {
  return member.role.key === PROJECT_ROLE_KEYS.projectAdmin && adminCount <= 1;
}
function ProjectMemberRole({
  member,
  projectAdminCount,
  isUpdatePending,
  onUpdateRole,
}: {
  member: ProjectMemberRead;
  projectAdminCount: number;
  isUpdatePending: boolean;
  onUpdateRole?: ProjectMembersTableProps["onUpdateRole"];
}) {
  const [roleKey, setRoleKey] = useState(member.role.key);
  const isRoleSelectDisabled = isLastAdmin(member, projectAdminCount);
  const isUpdateDisabled =
    roleKey === member.role.key || isUpdatePending || isRoleSelectDisabled;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={roleKey}
          disabled={isRoleSelectDisabled}
          onValueChange={setRoleKey}
        >
          <SelectTrigger className="w-52 max-w-full">
            <SelectValue placeholder="役割を選択" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {PROJECT_ROLE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isUpdateDisabled}
          onClick={() => {
            onUpdateRole?.(member, roleKey).catch(() => undefined);
          }}
        >
          {isUpdatePending ? <Spinner data-icon="inline-start" /> : null}
          更新
        </Button>
      </div>
      <p className="whitespace-normal mt-1 text-xs text-muted-foreground">
        現在: {getProjectRoleLabel(member.role.key)}
      </p>
    </>
  );
}
