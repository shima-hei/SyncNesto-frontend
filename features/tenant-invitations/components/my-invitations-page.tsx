"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { FormApiError } from "@/components/shared/forms/form-api-error";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PublicActionShell } from "@/features/auth/components/account-actions/public-action-shell";
import {
  acceptInvitationTenantsInvitationsInvitationIdAcceptPost as accept,
  declineInvitationTenantsInvitationsInvitationIdDeclinePost as decline,
  listMyInvitationsTenantsInvitationsGet,
} from "@/lib/api/generated/tenant-invitations/tenant-invitations";
import type { MyTenantInvitation } from "@/lib/api/generated/model";
import { InvitationSummary } from "./invitation-summary";

export function MyInvitationsPage({ userName }: { userName: string }) {
  const invitations = useQuery({
    queryKey: ["my-tenant-invitations"],
    queryFn: ({ signal }) => listMyInvitationsTenantsInvitationsGet({ signal }),
    retry: false,
    staleTime: 0,
  });
  const [declining, setDeclining] = useState<MyTenantInvitation | null>(null);
  const join = useMutation({
    mutationFn: (row: MyTenantInvitation) => accept(row.id),
    // 組織の選択から作り直すため、参加した組織を新しい画面で開く。
    onSuccess: ({ tenant_id }) =>
      window.location.assign(`/?tenant=${tenant_id}`),
    onError: () => void invitations.refetch(),
  });
  const refuse = useMutation({
    mutationFn: (row: MyTenantInvitation) => decline(row.id),
    onSettled: () => {
      setDeclining(null);
      void invitations.refetch();
    },
  });
  const pending = join.isPending || join.isSuccess || refuse.isPending;
  return (
    <PublicActionShell
      title="組織への招待"
      description={`${userName}さんに届いている招待です。参加すると、招待した組織の案件を利用できるようになります。`}
      loginHref="/"
      loginLabel="HOMEへ"
    >
      {invitations.isPending ? (
        <Skeleton className="h-32" />
      ) : invitations.isError ? (
        <DataLoadError
          error={invitations.error}
          resourceName="招待"
          isRetrying={invitations.isFetching}
          onRetry={() => void invitations.refetch()}
        />
      ) : (
        <div className="flex flex-col gap-6">
          {invitations.data.length === 0 ? (
            <p role="status" className="text-sm">
              届いている招待はありません。メールの招待が見つからない場合は、招待先のメールアドレスでログインしているか確認してください。
            </p>
          ) : (
            invitations.data.map((row) => (
              <section
                key={row.id}
                aria-label={row.organization_name}
                className="flex flex-col gap-3"
              >
                <InvitationSummary invitation={row} />
                <div className="flex flex-wrap gap-2">
                  <Button disabled={pending} onClick={() => join.mutate(row)}>
                    参加する
                  </Button>
                  <Button
                    variant="outline"
                    disabled={pending}
                    onClick={() => setDeclining(row)}
                  >
                    参加しない
                  </Button>
                </div>
              </section>
            ))
          )}
          <FormApiError error={join.error ?? refuse.error} />
        </div>
      )}
      <ConfirmDialog
        open={declining !== null}
        onOpenChange={(open) => {
          if (!open && !refuse.isPending) setDeclining(null);
        }}
        title="招待を辞退しますか？"
        description="辞退したことが招待した組織に伝わります。参加するには、もう一度招待してもらう必要があります。"
        confirmLabel="辞退する"
        isPending={refuse.isPending}
        onConfirm={() => {
          if (declining) refuse.mutate(declining);
        }}
      />
    </PublicActionShell>
  );
}
