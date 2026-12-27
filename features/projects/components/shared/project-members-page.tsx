"use client";

import { useState } from "react";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UserPlusIcon } from "lucide-react";
import { PageHeader } from "@/components/shared/layout/page-header";
import { ConflictResolutionDialog } from "@/components/shared/dialogs/conflict-resolution-dialog";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { EntityListView } from "@/components/shared/grids/entity-list-table";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { getConflictFields } from "@/lib/api/conflict";
import { useTenant } from "@/features/tenants/providers/tenant-provider";
import { useListMembersTenantsCurrentMembersGet } from "@/lib/api/generated/tenants/tenants";
import type { ProjectMemberRead } from "@/lib/api/generated/model";

import { PROJECT_ROLE_KEYS } from "@/features/auth/constants/roles";
import { getProjectRoleLabel } from "../../constants/project-roles";
import { useAddProjectMember } from "../../hooks/use-add-project-member";
import { useProject } from "../../hooks/use-project";
import { useProjectMembers } from "../../hooks/use-project-members";
import { useProjectMemberUsers } from "../../hooks/use-project-member-users";
import { useRemoveProjectMember } from "../../hooks/use-remove-project-member";
import { useUpdateProjectMember } from "../../hooks/use-update-project-member";
import { ProjectMemberForm } from "../forms/project-member-form";
import { ProjectMembersTable } from "../tables/project-members-table";
import { GuestParticipationsPanel } from "@/features/artifact-publications/components/access-controls";
import {
  GuestInvitationForm,
  GuestInvitationsPanel,
} from "@/features/guest-invitations/components/invitations-panel";
import { GuestProjectSettings } from "@/features/guest-workspace/components/guest-project-settings";

type ProjectMembersPageProps = {
  projectId: number;
  workspace: "joined" | "management";
  canManageMembers?: boolean;
  isPermissionLoading?: boolean;
  userSelectMode?: "directory" | "candidates";
};

type ProjectMemberRoleValues = {
  roleKey: string;
};

type ProjectMemberUpdateAttempt = {
  member: ProjectMemberRead;
  values: ProjectMemberRoleValues;
};

export function ProjectMembersPage({
  projectId,
  workspace,
  canManageMembers = true,
  isPermissionLoading = false,
  userSelectMode = "directory",
}: ProjectMembersPageProps) {
  const { user: currentUser } = useAuth();
  const [tab, setView] = useUrlFilterState("membersTab", "members");
  const [invitePage, setInvitePage] = useUrlFilterState("invitePage", 1);
  const view = tab === "guests" || tab === "invitations" ? tab : "members";
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteKind, setInviteKind] = useState<"member" | "guest">();
  const [sendingGuest, setSendingGuest] = useState(false);
  const [newInvitationId, setNewInvitationId] = useState<string>();
  const [updateAttempt, setUpdateAttempt] =
    useState<ProjectMemberUpdateAttempt | null>(null);
  const { project, isLoading: isProjectLoading } = useProject(projectId);
  const { members, isLoading: isMembersLoading } = useProjectMembers(projectId);
  const { canManageTenant } = useTenant();
  const useTenantDirectory = userSelectMode === "directory" && canManageTenant;
  const { users: projectUsers } = useProjectMemberUsers(
    projectId,
    { limit: 100 },
    !useTenantDirectory,
  );
  const tenantMembers = useListMembersTenantsCurrentMembersGet({
    query: { enabled: useTenantDirectory, retry: false },
  });
  const memberUserIds = members.map((member) => member.user_id);
  const memberUsers = useTenantDirectory
    ? (tenantMembers.data ?? [])
        .filter((person) => memberUserIds.includes(person.user_id))
        .map((person) => ({
          id: person.user_id,
          name: person.display_name,
          email: person.email,
        }))
    : projectUsers;
  const {
    addProjectMember,
    isPending: isAddPending,
    error: addError,
  } = useAddProjectMember(projectId);
  const {
    updateProjectMember,
    conflictCurrent,
    resetConflict,
    isPending: isUpdatePending,
  } = useUpdateProjectMember(projectId);
  const { removeProjectMember, isPending: isRemovePending } =
    useRemoveProjectMember(projectId);
  const projectAdminCount = members.filter(
    (member) => member.role.key === PROJECT_ROLE_KEYS.projectAdmin,
  ).length;
  const conflictValues = conflictCurrent
    ? toProjectMemberRoleValues(conflictCurrent)
    : null;
  const conflictFields =
    updateAttempt && conflictValues
      ? getConflictFields({
          original: toProjectMemberRoleValues(updateAttempt.member) as Record<
            string,
            unknown
          >,
          local: updateAttempt.values as Record<string, unknown>,
          current: conflictValues as Record<string, unknown>,
        })
      : [];

  const handleResetConflict = () => {
    setUpdateAttempt(null);
    resetConflict();
  };

  if (isProjectLoading || isPermissionLoading) {
    return <ProjectMembersSkeleton />;
  }

  if (!project) {
    return (
      <div className="text-sm text-muted-foreground">
        プロジェクト情報を取得できませんでした。
      </div>
    );
  }

  const memberList = (
    <div className="flex flex-col gap-3">
      <h2 className="text-base font-semibold">参加メンバー</h2>
      {useTenantDirectory && tenantMembers.isError && (
        <DataLoadError
          error={tenantMembers.error}
          isRetrying={tenantMembers.isFetching}
          resourceName="組織のメンバー情報"
          onRetry={() => void tenantMembers.refetch()}
        />
      )}
      <ProjectMembersTable
        projectId={projectId}
        members={members}
        users={memberUsers}
        isLoading={
          isMembersLoading || (useTenantDirectory && tenantMembers.isLoading)
        }
        canManageMembers={canManageMembers}
        currentUserId={currentUser?.id ?? null}
        projectAdminCount={projectAdminCount}
        isUpdatePending={isUpdatePending}
        isRemovePending={isRemovePending}
        onUpdateRole={(member, roleKey) => {
          setUpdateAttempt({
            member,
            values: {
              roleKey,
            },
          });

          return updateProjectMember({
            userId: member.user_id,
            version: member.version,
            roleKey,
          });
        }}
        onRemove={removeProjectMember}
      />
    </div>
  );
  const content = (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader
        title="メンバー管理"
        description={
          canManageMembers
            ? `${project.name} の参加者と招待を管理します。`
            : "招待・ゲストの管理にはプロジェクト管理者の権限が必要です。"
        }
        actions={
          canManageMembers ? (
            <Dialog
              open={inviteOpen}
              onOpenChange={(open) => {
                if (sendingGuest || isAddPending) return;
                if (open) setInviteKind(undefined);
                setInviteOpen(open);
              }}
            >
              <DialogTrigger asChild>
                <Button type="button">
                  <UserPlusIcon data-icon="inline-start" />
                  招待する
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                  <DialogTitle>
                    {inviteKind === "guest"
                      ? "外部ゲストを招待"
                      : inviteKind === "member"
                        ? "既存ユーザーを追加"
                        : "参加者を追加する"}
                  </DialogTitle>
                  <DialogDescription>
                    {inviteKind === "guest"
                      ? "本人が招待を受けると案件に参加できます。資料の閲覧や承認は、参加後に個別に設定します。"
                      : inviteKind === "member"
                        ? "登録済みのユーザーを選び、このプロジェクトでの役割を指定します。"
                        : "追加する相手に合わせて操作を選んでください。"}
                  </DialogDescription>
                </DialogHeader>
                {inviteKind === "guest" ? (
                  <GuestInvitationForm
                    projectId={projectId}
                    onSending={setSendingGuest}
                    onCreated={(id) => {
                      setNewInvitationId(id);
                      setInvitePage(1);
                      setView("invitations");
                      setInviteOpen(false);
                    }}
                  />
                ) : inviteKind === "member" ? (
                  <ProjectMemberForm
                    projectId={projectId}
                    excludedUserIds={memberUserIds}
                    isPending={isAddPending}
                    error={addError}
                    userSelectMode={
                      useTenantDirectory ? "candidates" : userSelectMode
                    }
                    onSubmit={async (values) => {
                      await addProjectMember(values);
                      setView("members");
                      setInviteOpen(false);
                    }}
                  />
                ) : (
                  <div className="grid gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setInviteKind("member")}
                    >
                      既存ユーザーを追加
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setInviteKind("guest")}
                    >
                      外部ゲストを招待
                    </Button>
                  </div>
                )}
              </DialogContent>
            </Dialog>
          ) : null
        }
      />
      {canManageMembers ? (
        <Tabs
          value={view}
          onValueChange={setView}
          activationMode="manual"
          className="min-w-0"
        >
          <TabsList
            aria-label="メンバー管理の表示"
            className="grid w-full grid-cols-3 sm:w-fit"
          >
            <TabsTrigger value="members">参加メンバー</TabsTrigger>
            <TabsTrigger value="guests">ゲスト</TabsTrigger>
            <TabsTrigger value="invitations">招待中</TabsTrigger>
          </TabsList>
          <TabsContent
            value="members"
            forceMount
            hidden={view !== "members"}
            className="min-w-0 data-[state=inactive]:hidden"
          >
            {memberList}
          </TabsContent>
          <TabsContent
            value="guests"
            forceMount
            hidden={view !== "guests"}
            className="min-w-0 data-[state=inactive]:hidden"
          >
            <div className="grid gap-5">
              <GuestParticipationsPanel
                projectId={projectId}
                canManage
                active={view === "guests"}
              />
              <GuestProjectSettings projectId={projectId} />
            </div>
          </TabsContent>
          <TabsContent
            value="invitations"
            forceMount
            hidden={view !== "invitations"}
            className="min-w-0 data-[state=inactive]:hidden"
          >
            <GuestInvitationsPanel
              key={newInvitationId ?? "initial"}
              projectId={projectId}
              page={invitePage}
              onPageChange={setInvitePage}
              newInvitationId={newInvitationId}
            />
          </TabsContent>
        </Tabs>
      ) : (
        memberList
      )}

      {updateAttempt && conflictCurrent && conflictValues ? (
        <ConflictResolutionDialog
          open
          fields={conflictFields}
          localValues={updateAttempt.values}
          currentValues={conflictValues}
          fieldLabels={PROJECT_MEMBER_CONFLICT_FIELD_LABELS}
          valueFormatters={PROJECT_MEMBER_CONFLICT_VALUE_FORMATTERS}
          isPending={isUpdatePending}
          onOpenChange={(open) => !open && handleResetConflict()}
          onResolve={async (resolvedValues) => {
            await updateProjectMember({
              userId: conflictCurrent.user_id,
              version: conflictCurrent.version,
              roleKey: resolvedValues.roleKey,
            });
          }}
        />
      ) : null}
    </div>
  );
  return (
    <EntityListView.Provider value={workspace}>
      {content}
    </EntityListView.Provider>
  );
}

function ProjectMembersSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-64" />
      </div>
      <Skeleton className="h-32 w-full max-w-2xl" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

const toProjectMemberRoleValues = (
  member: ProjectMemberRead,
): ProjectMemberRoleValues => {
  return {
    roleKey: member.role.key,
  };
};

const PROJECT_MEMBER_CONFLICT_FIELD_LABELS = {
  roleKey: "権限",
} satisfies Partial<Record<keyof ProjectMemberRoleValues, string>>;

const PROJECT_MEMBER_CONFLICT_VALUE_FORMATTERS = {
  roleKey: (value: unknown) =>
    typeof value === "string" ? getProjectRoleLabel(value) : "-",
} satisfies Partial<
  Record<keyof ProjectMemberRoleValues, (value: unknown) => string>
>;
