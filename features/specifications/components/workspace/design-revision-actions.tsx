"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CircleCheckIcon, EllipsisIcon, PencilIcon } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";
import type { SpecificationRead } from "@/lib/api/generated/model";
import { updateSpecification, withdrawRevision } from "../../lib/api";
import {
  revisionViews,
  type EditPurpose,
  type RevisionView,
} from "../../lib/design-revision";
import { isPlanned } from "../../lib/implementation-status";
import { initialValues } from "../../lib/specification";
import {
  ImplementConfirmDialog,
  useImplementationStatus,
} from "./design-implementation-status";

/** 見出しの右に置く、状態ごとの操作。よく使う2つまでと「…」にまとめる。 */
export function DesignRevisionActions({
  projectId,
  row,
  disabled,
  editable,
  onEdit,
  onHistory,
  onSaved,
}: {
  projectId: number;
  row: SpecificationRead;
  /** 未保存の内容があるときなど、状態を変えられない間はtrue。 */
  disabled: boolean;
  /** 実装済みの設計で、編集の目的を選べるとき。 */
  editable: boolean;
  onEdit: (purpose: EditPurpose) => void;
  onHistory: () => void;
  onSaved: (row: SpecificationRead) => Promise<void>;
}) {
  const [confirming, setConfirming] = useState<SpecificationRead | null>(null);
  const [withdrawing, setWithdrawing] = useState<SpecificationRead | null>(
    null,
  );
  const implementation = useImplementationStatus(projectId);
  const planned = isPlanned(row);
  const status = row.implementation_status;
  const restore = useMutation({
    mutationFn: ({
      plan,
      version,
    }: {
      plan: SpecificationRead;
      version: number;
    }) =>
      updateSpecification(projectId, plan.id, {
        ...initialValues(plan.kind, plan),
        version,
        change_kind: "revision",
      }),
    onSuccess: async (saved) => {
      await onSaved(saved);
      toast.success("取りやめた改修案を戻しました。");
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const withdraw = useMutation({
    mutationFn: (plan: SpecificationRead) =>
      withdrawRevision(projectId, plan.id, { version: plan.version }),
    onSuccess: async (saved, plan) => {
      setWithdrawing(null);
      await onSaved(saved);
      toast.success("改修を取りやめ、今の実装と同じ内容に戻しました。", {
        duration: 10000,
        closeButton: true,
        action: {
          label: "元に戻す",
          onClick: () => restore.mutate({ plan, version: saved.version }),
        },
      });
    },
    onError: (error) => {
      setWithdrawing(null);
      toast.error(getApiErrorMessage(error));
    },
  });
  const blocked =
    disabled ||
    implementation.pending ||
    withdraw.isPending ||
    restore.isPending;
  const edit = (purpose: EditPurpose, label: string) => (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={blocked}
      onClick={() => onEdit(purpose)}
    >
      <PencilIcon data-icon="inline-start" />
      {label}
    </Button>
  );

  return (
    <>
      {editable &&
        (planned ? (
          edit("revision", "改修案を編集")
        ) : (
          <>
            {edit("wording", "記載を編集")}
            {edit("revision", "改修する")}
          </>
        ))}
      {status !== "deprecated" && (status !== "implemented" || planned) && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={blocked}
          onClick={() => setConfirming(row)}
        >
          <CircleCheckIcon data-icon="inline-start" />
          実装済みにする
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            aria-label="その他の操作"
          >
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          {planned && (
            <>
              <DropdownMenuItem
                variant="destructive"
                disabled={blocked}
                onSelect={() => setWithdrawing(row)}
                className="flex-col items-start gap-0.5"
              >
                改修を取りやめる
                <span className="text-xs">
                  今の実装（版{row.implemented_version}）と同じ内容に戻す
                </span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem onSelect={onHistory}>版履歴</DropdownMenuItem>
          <DropdownMenuSeparator />
          {status === "deprecated" && row.implemented_version && (
            <DropdownMenuItem
              disabled={blocked}
              onSelect={() =>
                void implementation.apply(
                  [row],
                  "implemented",
                  row.implemented_version,
                )
              }
            >
              実装済みに戻す
            </DropdownMenuItem>
          )}
          {status !== "not_implemented" && (
            <DropdownMenuItem
              disabled={blocked}
              onSelect={() =>
                void implementation.apply([row], "not_implemented")
              }
            >
              {status ? "未実装に戻す" : "未実装にする"}
            </DropdownMenuItem>
          )}
          {status !== "deprecated" && (
            <DropdownMenuItem
              disabled={blocked}
              onSelect={() => void implementation.apply([row], "deprecated")}
            >
              廃止にする
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <ImplementConfirmDialog
        rows={confirming && [confirming]}
        pending={implementation.pending}
        onClose={() => setConfirming(null)}
        onConfirm={async () => {
          if (confirming)
            await implementation.apply([confirming], "implemented");
          setConfirming(null);
        }}
      />
      <ConfirmDialog
        open={Boolean(withdrawing)}
        onOpenChange={(open) => {
          if (!open && !withdraw.isPending) setWithdrawing(null);
        }}
        title={`「${row.title}」の改修を取りやめますか？`}
        description={`変更点 ${row.change_count ?? 0}件をすべて取り消し、設計を今の実装（版${row.implemented_version}）と同じ内容に戻します。取りやめた改修案（版${row.version}）は版履歴に残ります。一部だけやめるときは、編集画面で項目ごとに戻せます。${
          row.status === "in_review" || row.status === "approved"
            ? "レビューや承認の対象だった内容から変わるため、確認状況は下書きに戻ります。"
            : ""
        }`}
        confirmLabel="改修を取りやめる"
        destructive
        isPending={withdraw.isPending}
        onConfirm={async () => {
          if (withdrawing)
            await withdraw.mutateAsync(withdrawing).catch(() => undefined);
        }}
      />
    </>
  );
}

/** 改修予定のときだけ、同じ場所で3つの内容を切り替える。 */
export function RevisionViewSwitch({
  view,
  row,
  onChange,
}: {
  view: RevisionView;
  row: Pick<
    SpecificationRead,
    "version" | "implemented_version" | "change_count"
  >;
  onChange: (view: RevisionView) => void;
}) {
  const notes = {
    after: `これから実装する内容（版${row.version}）`,
    live: `今動いている内容（版${row.implemented_version}・閲覧専用）`,
    diff: `版${row.implemented_version}と版${row.version}の違い`,
  } satisfies Record<RevisionView, string>;
  return (
    <div className="@container">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={view}
          aria-label="表示する内容"
          className="w-full bg-background @md:w-auto [&>button]:flex-1 @md:[&>button]:flex-none"
          onValueChange={(value) => {
            if (value) onChange(value as RevisionView);
          }}
        >
          {Object.entries(revisionViews).map(([value, label]) => (
            <ToggleGroupItem key={value} value={value} className="px-3">
              {label}
              {value === "diff" && ` ${row.change_count ?? 0}`}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p role="status" className="text-xs text-muted-foreground">
          {notes[view]}
        </p>
      </div>
    </div>
  );
}
