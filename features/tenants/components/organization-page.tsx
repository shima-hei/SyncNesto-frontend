"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/layout/page-header";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { useDraftLeaveGuard } from "@/components/shared/navigation/use-draft-leave-guard";
import {
  useUrlFilterState,
  useViewDetailHref,
} from "@/hooks/use-url-filter-state";
import { TableListSkeleton } from "@/components/shared/tables/table-list-skeleton";
import { ResourceDeleteDialog } from "@/components/shared/dialogs/resource-delete-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { listColumns } from "@/components/shared/grids/list-columns";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTabState } from "@/hooks/use-url-tab-state";
import type { TenantMemberRead } from "@/lib/api/generated/model";
import {
  listMembersTenantsCurrentMembersGet,
  removeMemberTenantsCurrentMembersUserIdDelete,
  updateMemberTenantsCurrentMembersUserIdPatch,
  updateTenantTenantsCurrentPatch,
} from "@/lib/api/generated/tenants/tenants";
import {
  createInvitationTenantsCurrentInvitationsPost,
  listInvitationsTenantsCurrentInvitationsGet,
} from "@/lib/api/generated/tenant-invitations/tenant-invitations";
import { TenantAdminGuard, useTenant } from "../providers/tenant-provider";
import { MemberAccountActions } from "./member-account-actions";
import { MembershipList } from "./membership-list";
import { MemberName } from "./member-name";
import { MemberDetailDialog } from "./member-detail-dialog";
import { OrganizationInvitations } from "./organization-invitations";
import { TENANT_ROLE_LABELS } from "../constants/roles";

type Role = keyof typeof TENANT_ROLE_LABELS;
const TABS = ["members", "invitations", "settings"] as const;

const memberColumns = listColumns<
  TenantMemberRead,
  "user" | "department" | "role" | "status"
>("all", {
  user: {
    label: "ユーザー",
    width: 270,
    required: true,
    text: (member) => [member.display_name, member.email].join(" "),
  },
  department: {
    label: "部署・役職",
    width: 206,
    text: (member) =>
      [member.department, member.position].filter(Boolean).join(" / ") || "—",
    render: (member) => (
      <span className="whitespace-normal break-all">
        {[member.department, member.position].filter(Boolean).join(" / ") ||
          "—"}
      </span>
    ),
  },
  role: {
    label: "組織内の役割",
    width: 180,
    text: (member) => TENANT_ROLE_LABELS[member.role_key],
  },
  status: {
    label: "状態",
    width: 115,
    text: (member) => (member.status === "active" ? "有効" : "停止中"),
    render: (member) => (
      <Badge variant={member.status === "active" ? "secondary" : "outline"}>
        {member.status === "active" ? "有効" : "停止中"}
      </Badge>
    ),
  },
});

export function OrganizationPage() {
  return (
    <TenantAdminGuard>
      <OrganizationContent />
    </TenantAdminGuard>
  );
}

function OrganizationContent() {
  const { tenant, refreshChoices } = useTenant();
  const client = useQueryClient();
  const key = ["tenant", tenant?.id, "members"];
  const members = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => listMembersTenantsCurrentMembersGet({ signal }),
    retry: false,
  });
  const invitationsKey = ["tenant", tenant?.id, "invitations"];
  const invitations = useQuery({
    queryKey: invitationsKey,
    queryFn: ({ signal }) =>
      listInvitationsTenantsCurrentInvitationsGet({ signal }),
    retry: false,
  });
  const waiting = invitations.data?.filter(
    (row) => row.status === "pending",
  ).length;
  const [tab, setTab] = useUrlTabState({
    values: TABS,
    defaultValue: "members",
    clearOnTabChange: ["member"],
  });
  const list = useRef<HTMLDivElement>(null);
  const [memberId, setMemberId] = useUrlFilterState<number | null>(
    "member",
    null,
  );
  const href = useViewDetailHref("member");
  const [editingName, setEditingName] = useState<number | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const renaming =
    editingName !== null && !!members.data?.some((m) => m.id === editingName);
  const guard = useDraftLeaveGuard(
    renaming,
    "移動すると、編集中の名前は保存されません。",
    savingName,
  );
  const [edit, setEdit] = useState<TenantMemberRead | "invite" | null>(null);
  const [removing, setRemoving] = useState<TenantMemberRead | null>(null);
  const [savingMember, setSavingMember] = useState(false);
  const remove = useMutation({
    mutationFn: (member: TenantMemberRead) =>
      removeMemberTenantsCurrentMembersUserIdDelete(member.user_id, {
        version: member.version,
      }),
    onSuccess: () => {
      setRemoving(null);
      void client.invalidateQueries({ queryKey: key });
      refreshChoices();
      toast.success("組織から所属を削除しました");
    },
    onError: (error) => toast.error(error.message),
  });
  if (!tenant) return null;
  const canEdit = (member: TenantMemberRead) =>
    member.role_key !== "tenant_owner" || tenant.role_key === "tenant_owner";
  const canRename = (member: TenantMemberRead) =>
    canEdit(member) && (!renaming || editingName === member.id);
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader
        title={tenant.name}
        description="組織内の所属・権限・プロフィールを管理します。"
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/organization/audit-logs">監査ログ</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/projects/management">案件管理</Link>
            </Button>
          </>
        }
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="members">メンバー</TabsTrigger>
          <TabsTrigger value="invitations" disabled={renaming}>
            招待中
            {waiting ? `（${waiting}）` : null}
          </TabsTrigger>
          <TabsTrigger value="settings" disabled={renaming}>
            組織設定
          </TabsTrigger>
        </TabsList>
        <TabsContent
          ref={list}
          value="members"
          className="flex min-w-0 flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              案件ごとの権限は、各案件のメンバー管理で設定します。
            </p>
            <div className="flex flex-wrap gap-2" inert={renaming}>
              <Button onClick={() => setEdit("invite")}>メンバーを招待</Button>
            </div>
          </div>
          {members.isPending ? (
            <TableListSkeleton avatar />
          ) : members.isError ? (
            <DataLoadError
              error={members.error}
              resourceName="メンバー"
              isRetrying={members.isFetching}
              onRetry={() => void members.refetch()}
            />
          ) : (
            <MembershipList
              view="members"
              rows={members.data}
              editing={renaming}
            >
              {(rows, emptyMessage) => (
                <EntityListTable
                  projectId="organization"
                  preference="members"
                  label="組織メンバー"
                  identifier="user"
                  title="user"
                  pinnable="department"
                  rows={rows}
                  {...memberColumns}
                  linkOnly
                  canRename={canRename}
                  getHref={(member) => href(member.id)}
                  renderCell={(member, column, moveByTab) =>
                    column === "user" ? (
                      <MemberName
                        key={editorKey}
                        member={member}
                        tenantId={tenant.id}
                        href={href(member.id)}
                        editable={canRename(member)}
                        moveByTab={moveByTab}
                        onSavingChange={setSavingName}
                        onEditingChange={(active) =>
                          setEditingName(active ? member.id : null)
                        }
                        onSaved={async () => {
                          await client.invalidateQueries({ queryKey: key });
                          refreshChoices();
                        }}
                      />
                    ) : (
                      memberColumns.renderCell(member, column)
                    )
                  }
                  actionWidth={164}
                  rowActions={(member) => (
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={renaming || !canEdit(member)}
                        onClick={() => setEdit(member)}
                      >
                        編集
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={renaming || !canEdit(member)}
                        onClick={() => setRemoving(member)}
                      >
                        所属削除
                      </Button>
                    </div>
                  )}
                  emptyMessage={emptyMessage}
                />
              )}
            </MembershipList>
          )}
        </TabsContent>
        <TabsContent
          value="invitations"
          className="flex min-w-0 flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              本人が承諾すると、メンバーに加わります。
            </p>
            <Button onClick={() => setEdit("invite")}>メンバーを招待</Button>
          </div>
          <OrganizationInvitations
            invitations={invitations}
            queryKey={invitationsKey}
          />
        </TabsContent>
        <TabsContent value="settings">
          <OrganizationSettings />
        </TabsContent>
      </Tabs>
      {tab === "members" && memberId && members.isSuccess && (
        <MemberDetailDialog
          member={members.data.find((member) => member.id === memberId)}
          close={() => setMemberId(null)}
          restoreFocus={() => {
            const link = list.current?.querySelector<HTMLElement>(
              `a[data-list-return="member-${memberId}"]`,
            );
            (link ?? list.current?.querySelector("input"))?.focus();
          }}
        />
      )}
      <ConfirmDialog
        {...guard.dialogProps}
        onConfirm={() => {
          if (savingName) return;
          setEditorKey((key) => key + 1);
          setEditingName(null);
          guard.dialogProps.onConfirm();
        }}
      />
      <Dialog
        open={edit !== null}
        onOpenChange={(open) => {
          if (!open && !savingMember) setEdit(null);
        }}
      >
        <DialogContent className="max-h-[85svh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {edit === "invite" ? "メンバーを招待" : "所属を編集"}
            </DialogTitle>
            <DialogDescription>
              {edit === "invite"
                ? "入力したメールアドレスへ招待を送ります。本人が承諾するまで、組織には参加しません。"
                : "メール・パスワードは共通のログイン情報です。ここでは組織内の情報を管理します。"}
            </DialogDescription>
          </DialogHeader>
          {edit !== null ? (
            <MemberForm
              key={
                typeof edit === "string" ? edit : `${edit.id}:${edit.version}`
              }
              mode={edit}
              onBusy={setSavingMember}
              busy={savingMember}
              onSaved={() => {
                void client.invalidateQueries({ queryKey: key });
                void client.invalidateQueries({ queryKey: invitationsKey });
                refreshChoices();
              }}
              onClose={() => setEdit(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <ResourceDeleteDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        resourceName="この組織への所属"
        description={`${removing?.display_name ?? "ユーザー"}の組織内のProject所属も無効になります。他の組織への所属は継続します。`}
        isPending={remove.isPending}
        onConfirm={() => {
          if (removing) return remove.mutateAsync(removing);
        }}
      />
    </div>
  );
}

function RoleSelect({
  value,
  onChange,
}: {
  value: Role;
  onChange: (value: Role) => void;
}) {
  const { tenant } = useTenant();
  return (
    <Field>
      <FieldLabel htmlFor="member-role">組織内の役割</FieldLabel>
      <Select value={value} onValueChange={(value) => onChange(value as Role)}>
        <SelectTrigger id="member-role">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {(Object.keys(TENANT_ROLE_LABELS) as Role[])
              .filter(
                (key) =>
                  key !== "tenant_owner" || tenant?.role_key === "tenant_owner",
              )
              .map((key) => (
                <SelectItem key={key} value={key}>
                  {TENANT_ROLE_LABELS[key]}
                </SelectItem>
              ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
}

function MemberForm({
  mode,
  onSaved,
  onClose,
  onBusy,
  busy,
}: {
  mode: TenantMemberRead | "invite";
  onSaved: () => void;
  onClose: () => void;
  onBusy: (busy: boolean) => void;
  busy: boolean;
}) {
  const member = typeof mode === "string" ? null : mode;
  const [role, setRole] = useState<Role>(member?.role_key ?? "tenant_member");
  const [status, setStatus] = useState(member?.status ?? "active");
  const mutation = useMutation({
    onMutate: () => onBusy(true),
    onSettled: () => onBusy(false),
    mutationFn: async (form: FormData) => {
      const email = String(form.get("email") ?? "");
      const profile = {
        display_name: String(form.get("display_name") ?? ""),
        department: String(form.get("department") ?? "") || null,
        position: String(form.get("position") ?? "") || null,
        role_key: role,
      };
      if (mode === "invite")
        return (
          await createInvitationTenantsCurrentInvitationsPost({
            email,
            ...profile,
          })
        ).email_delivery;
      await updateMemberTenantsCurrentMembersUserIdPatch(mode.user_id, {
        ...profile,
        version: mode.version,
        status: status === "active" ? "active" : "suspended",
      });
      return null;
    },
    onSuccess: (delivery) => {
      onSaved();
      // 未送信のときは、案内し直す方法を読み終えるまで画面を残す。
      if (delivery === "failed") return;
      toast.success(
        delivery === "sent"
          ? "招待メールを送信しました"
          : delivery === "skipped"
            ? "登録しました（デモのためメールは送信しません）"
            : "保存しました",
      );
      onClose();
    },
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || mutation.isPending) return;
    mutation.mutate(new FormData(event.currentTarget));
  };
  if (mutation.data === "failed")
    return (
      <div className="flex flex-col gap-3">
        <p role="alert" className="text-sm">
          招待は作成しましたが、メールを送信できませんでした。時間をおいてから、「招待中」のタブで「再送」を押してください。
        </p>
        <Button onClick={onClose}>確認して閉じる</Button>
      </div>
    );
  return (
    <>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <FieldGroup>
          {member ? (
            <p className="text-sm text-muted-foreground">{member.email}</p>
          ) : (
            <TextField
              name="email"
              label="メールアドレス"
              type="email"
              required
            />
          )}
          <TextField
            name="display_name"
            label="組織内の表示名"
            defaultValue={member?.display_name}
            required
          />
          <TextField
            name="department"
            label="部署"
            defaultValue={member?.department ?? ""}
          />
          <TextField
            name="position"
            label="役職"
            defaultValue={member?.position ?? ""}
          />
          <RoleSelect value={role} onChange={setRole} />
          {member ? (
            <Field>
              <FieldLabel htmlFor="member-status">組織内の利用状態</FieldLabel>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger id="member-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="active">有効</SelectItem>
                    <SelectItem value="suspended">停止</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          ) : null}
        </FieldGroup>
        {mutation.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {mutation.error.message}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={busy || mutation.isPending}
          >
            キャンセル
          </Button>
          <Button disabled={busy || mutation.isPending}>
            {mode === "invite"
              ? mutation.isPending
                ? "送信中…"
                : "招待を送る"
              : mutation.isPending
                ? "保存中…"
                : "保存"}
          </Button>
        </div>
      </form>
      {member ? (
        <MemberAccountActions member={member} disabled={busy} onBusy={onBusy} />
      ) : null}
    </>
  );
}

export function TextField({
  name,
  label,
  id,
  ...props
}: { name: string; label: string } & React.ComponentProps<typeof Input>) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <Field>
      <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
      <Input id={inputId} name={name} maxLength={255} {...props} />
    </Field>
  );
}

function OrganizationSettings() {
  const { tenant } = useTenant();
  const update = useMutation({
    mutationFn: (name: string) =>
      updateTenantTenantsCurrentPatch({ name, version: tenant!.version }),
    onSuccess: () => window.location.reload(),
  });
  if (!tenant) return null;
  return (
    <form
      className="flex max-w-xl flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        update.mutate(
          String(new FormData(event.currentTarget).get("organization_name")),
        );
      }}
    >
      <FieldGroup>
        <TextField
          name="organization_name"
          label="組織名"
          defaultValue={tenant.name}
          required
        />
        <Field>
          <FieldLabel>組織識別子</FieldLabel>
          <p className="text-sm">{tenant.slug}</p>
        </Field>
      </FieldGroup>
      {update.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {update.error.message}
        </p>
      ) : null}
      <Button className="self-start" disabled={update.isPending}>
        組織情報を保存
      </Button>
    </form>
  );
}
