"use client";

import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { listColumns } from "@/components/shared/grids/list-columns";
import { TableListSkeleton } from "@/components/shared/tables/table-list-skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { TenantInvitationRead } from "@/lib/api/generated/model";
import {
  cancelInvitationTenantsCurrentInvitationsInvitationIdDelete,
  resendInvitationTenantsCurrentInvitationsInvitationIdResendPost,
} from "@/lib/api/generated/tenant-invitations/tenant-invitations";
import { TENANT_ROLE_LABELS } from "../constants/roles";
import { useTenant } from "../providers/tenant-provider";

const statusLabel = (row: TenantInvitationRead) =>
  row.status === "declined"
    ? "辞退"
    : row.status === "expired"
      ? "期限切れ"
      : row.email_delivery === "failed"
        ? "未送信"
        : "招待中";

const expiresOn = (row: TenantInvitationRead) =>
  new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium" }).format(
    new Date(row.expires_at),
  );

const columns = listColumns<
  TenantInvitationRead,
  "person" | "role" | "status" | "expires"
>("all", {
  person: {
    label: "招待先",
    width: 300,
    required: true,
    text: (row) => `${row.display_name} ${row.email}`,
    render: (row) => (
      <div className="min-w-0">
        <p className="truncate">{row.display_name}</p>
        <p className="truncate text-xs text-muted-foreground">{row.email}</p>
      </div>
    ),
  },
  role: {
    label: "組織内の役割",
    width: 180,
    text: (row) => TENANT_ROLE_LABELS[row.role_key],
  },
  status: {
    label: "状態",
    width: 115,
    text: statusLabel,
    render: (row) => (
      <Badge variant={statusLabel(row) === "招待中" ? "secondary" : "outline"}>
        {statusLabel(row)}
      </Badge>
    ),
  },
  expires: {
    label: "有効期限",
    width: 140,
    text: expiresOn,
    sortBy: (row) => row.expires_at,
  },
});

export function OrganizationInvitations({
  invitations,
  queryKey,
}: {
  invitations: UseQueryResult<TenantInvitationRead[]>;
  queryKey: readonly unknown[];
}) {
  const { tenant } = useTenant();
  const client = useQueryClient();
  const [canceling, setCanceling] = useState<TenantInvitationRead | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey });
  const resend = useMutation({
    mutationFn: (row: TenantInvitationRead) =>
      resendInvitationTenantsCurrentInvitationsInvitationIdResendPost(row.id),
    onSuccess: (row) => {
      if (row.email_delivery === "failed")
        toast.error(
          "メールを送信できませんでした。時間をおいて再送してください",
        );
      else toast.success("招待メールを再送しました");
    },
    onError: (error) => toast.error(error.message),
    onSettled: refresh,
  });
  const cancel = useMutation({
    mutationFn: (row: TenantInvitationRead) =>
      cancelInvitationTenantsCurrentInvitationsInvitationIdDelete(row.id),
    onSuccess: () => {
      toast.success("招待を取り消しました");
      setCanceling(null);
    },
    onError: (error) => toast.error(error.message),
    onSettled: refresh,
  });
  if (invitations.isPending) return <TableListSkeleton />;
  if (invitations.isError)
    return (
      <DataLoadError
        error={invitations.error}
        resourceName="招待"
        isRetrying={invitations.isFetching}
        onRetry={() => void invitations.refetch()}
      />
    );
  // 所有者の招待は、所有者だけが扱える。
  const canEdit = (row: TenantInvitationRead) =>
    row.role_key !== "tenant_owner" || tenant?.role_key === "tenant_owner";
  return (
    <>
      <EntityListTable
        projectId="organization"
        preference="invitations"
        label="組織への招待"
        identifier="person"
        title="person"
        rows={invitations.data}
        {...columns}
        actionWidth={164}
        rowActions={(row) => (
          <div className="flex justify-end gap-2">
            {row.status !== "declined" && (
              <Button
                size="sm"
                variant="outline"
                disabled={resend.isPending || !canEdit(row)}
                onClick={() => resend.mutate(row)}
              >
                再送
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              disabled={!canEdit(row)}
              onClick={() => setCanceling(row)}
            >
              {row.status === "declined" ? "削除" : "取り消し"}
            </Button>
          </div>
        )}
        emptyMessage="承諾を待っている招待はありません。"
      />
      <ConfirmDialog
        open={canceling !== null}
        onOpenChange={(open) => {
          if (!open && !cancel.isPending) setCanceling(null);
        }}
        title={
          canceling?.status === "declined"
            ? "辞退された招待を一覧から消しますか？"
            : "招待を取り消しますか？"
        }
        description={
          canceling?.status === "declined"
            ? "もう一度招待するときは、新しく招待を送ってください。"
            : `${canceling?.email ?? ""} に送ったリンクは使えなくなります。`
        }
        confirmLabel={canceling?.status === "declined" ? "消す" : "取り消す"}
        isPending={cancel.isPending}
        onConfirm={() => {
          if (canceling) cancel.mutate(canceling);
        }}
      />
    </>
  );
}
