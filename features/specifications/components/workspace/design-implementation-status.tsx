"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ChevronDownIcon,
  CircleCheckIcon,
  CircleIcon,
  PencilIcon,
  XCircleIcon,
} from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/shared/display/status-badge";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";
import type { SpecificationRead } from "@/lib/api/generated/model";
import { updateImplementationStatus } from "../../lib/api";
import {
  implementationLabel,
  implementationLabels,
  implementationValue,
  implementedResult,
  isPlanned,
  plannedLabel,
  type ImplementationRow,
  type ImplementationState,
  type ImplementationStatus,
} from "../../lib/implementation-status";
import { specificationKeys } from "../../lib/specification";
import { designKey } from "../../lib/workspace";

const tones = {
  not_implemented: "neutral",
  implemented: "success",
  deprecated: "danger",
} as const;
const icons = {
  not_implemented: CircleIcon,
  implemented: CircleCheckIcon,
  deprecated: XCircleIcon,
} as const;

/** 実装状態と改修予定を、別の2つのバッジで並べる。 */
export function DesignImplementationBadges({
  row,
  icon = false,
}: {
  row: ImplementationState;
  icon?: boolean;
}) {
  const status = row.implementation_status;
  if (!status)
    return <span className="text-xs text-muted-foreground">未設定</span>;
  const Icon = icons[status];
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <StatusBadge tone={tones[status]}>
        {icon && <Icon aria-hidden />}
        {implementationLabels[status]}
      </StatusBadge>
      {isPlanned(row) && <DesignPlannedBadge icon={icon} />}
    </span>
  );
}

export function DesignPlannedBadge({ icon = true }: { icon?: boolean }) {
  return (
    <StatusBadge tone="changed">
      {icon && <PencilIcon aria-hidden />}
      {plannedLabel}
    </StatusBadge>
  );
}

/** 関連先や概要では、廃止した設計だけを目立たせる。 */
export function DesignDeprecatedBadge({
  status,
}: {
  status: ImplementationStatus | null | undefined;
}) {
  return status === "deprecated" ? (
    <DesignImplementationBadges row={{ implementation_status: status }} />
  ) : null;
}

/** 実装状態を変える。確認した版を一緒に送り、直後は元に戻せる。 */
export function useImplementationStatus(
  projectId: number,
  onBusy?: (busy: boolean) => void,
) {
  const cache = useQueryClient();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);

  async function run(task: () => Promise<void>) {
    if (busy.current) return false;
    busy.current = true;
    setPending(true);
    onBusy?.(true);
    try {
      await task();
      return true;
    } catch (error) {
      toast.error(
        mutationFailure(error) === "unknown"
          ? "実装状態の保存結果を確認できませんでした。表示を読み込み直して確認してください。"
          : getApiErrorMessage(error),
      );
      return false;
    } finally {
      await Promise.all([
        cache.invalidateQueries({ queryKey: designKey(projectId) }),
        cache.invalidateQueries({ queryKey: specificationKeys.all(projectId) }),
      ]);
      busy.current = false;
      setPending(false);
      onBusy?.(false);
    }
  }

  async function save(
    rows: readonly Pick<ImplementationRow, "id" | "version">[],
    status: ImplementationStatus | null,
    implementedVersion?: number | null,
  ) {
    const saved = await updateImplementationStatus(projectId, {
      specification_ids: rows.map((row) => row.id),
      implementation_status: status,
      versions: Object.fromEntries(rows.map((row) => [row.id, row.version])),
      ...(implementedVersion && { implemented_version: implementedVersion }),
    });
    // 版が変わらないため、編集中の下書きはそのまま続けられる。
    for (const row of saved)
      cache.setQueryData<SpecificationRead>(
        specificationKeys.detail(projectId, row.id),
        (previous) =>
          previous && {
            ...previous,
            implementation_status: row.implementation_status,
            implemented_version: row.implemented_version,
            change_count: row.change_count,
          },
      );
  }

  const restore = (rows: readonly ImplementationRow[]) =>
    run(async () => {
      // 実装済みの版は1件ずつ指定するため、ほかの状態だけをまとめて戻す。
      const grouped = Map.groupBy(rows, (row) =>
        row.implementation_status === "implemented"
          ? `implemented:${row.id}`
          : (row.implementation_status ?? null),
      );
      for (const group of grouped.values()) {
        const [first] = group;
        const implemented = first.implementation_status === "implemented";
        await save(
          group,
          first.implementation_status ?? null,
          implemented ? first.implemented_version : undefined,
        );
      }
      toast.success("実装状態を元に戻しました。");
    });

  const apply = (
    rows: readonly ImplementationRow[],
    status: ImplementationStatus | null,
    implementedVersion?: number | null,
  ) =>
    run(async () => {
      await save(rows, status, implementedVersion);
      const label = implementationLabel(status);
      toast.success(
        rows.length > 1
          ? `${rows.length}件の実装状態を「${label}」にしました。`
          : `「${rows[0].title}」の実装状態を「${label}」にしました。`,
        {
          duration: 10000,
          closeButton: true,
          action: { label: "元に戻す", onClick: () => void restore(rows) },
        },
      );
    });

  return { pending, apply };
}

/** どの版を今動いている内容として記録するかを、確定の前に見せる。 */
export function ImplementConfirmDialog({
  rows,
  version,
  pending,
  onConfirm,
  onClose,
}: {
  /** 確認を開いた時点の設計。nullのときは閉じている。 */
  rows: ImplementationRow[] | null;
  /** 最新より前の版を記録するときに指定する。 */
  version?: number;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [shown, setShown] = useState(rows);
  // 閉じる動きの間も、直前の内容を残す。
  if (rows && rows !== shown) setShown(rows);
  const single = shown?.length === 1 ? shown[0] : undefined;
  const number = version ?? single?.version;
  return (
    <AlertDialog
      open={Boolean(rows)}
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <AlertDialogContent className="data-[size=default]:sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {single
              ? isPlanned(single)
                ? `「${single.title}」の改修を実装済みにしますか？`
                : `「${single.title}」を実装済みにしますか？`
              : `${shown?.length ?? 0}件を実装済みにしますか？`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {single
              ? `版${number}を、今動いている内容として記録します。${
                  version && version < single.version
                    ? "その後の版との違いは「改修予定」として残ります。"
                    : isPlanned(single)
                      ? "「改修予定」の表示は消えます。"
                      : ""
                }`
              : "それぞれの最新の版を、今動いている内容として記録します。"}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {!single && (
          <ul className="max-h-[50dvh] divide-y overflow-auto border-y text-sm">
            {shown?.map((row) => (
              <li
                key={row.id}
                className="grid gap-x-3 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
              >
                <span className="wrap-anywhere">{row.title}</span>
                <span className="text-muted-foreground">
                  {implementedResult(row)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>キャンセル</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            {pending && <Spinner data-icon="inline-start" />}
            {single
              ? "実装済みにする"
              : `${shown?.length ?? 0}件を実装済みにする`}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** 一覧で選んだ設計を、同じ実装状態にそろえる。 */
export function DesignImplementationMenu({
  projectId,
  rows,
  variant,
  disabled = false,
  allowOpen,
  onBusy,
}: {
  projectId: number;
  rows: ImplementationRow[];
  /** 選択バーのほかの操作に見た目を合わせる。 */
  variant: "outline" | "ghost";
  disabled?: boolean;
  allowOpen?: () => boolean;
  onBusy?: (busy: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState<ImplementationRow[] | null>(
    null,
  );
  const { pending, apply } = useImplementationStatus(projectId, onBusy);
  const blocked = disabled || pending || !rows.length;
  const confirm = () => {
    if (!allowOpen || allowOpen()) setConfirming(rows);
  };

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant={variant}
        disabled={blocked}
        onClick={confirm}
      >
        実装済みにする
      </Button>
      <DropdownMenu
        open={open}
        onOpenChange={(next) => {
          if (!next || !allowOpen || allowOpen()) setOpen(next);
        }}
      >
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant={variant}
            disabled={blocked}
            aria-label="実装状態を変更"
          >
            実装状態
            <ChevronDownIcon aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuRadioGroup
            aria-label="実装状態"
            value=""
            onValueChange={(value) => {
              const status = implementationValue(value);
              if (status === "implemented") setConfirming(rows);
              else void apply(rows, status);
            }}
          >
            {[...Object.entries(implementationLabels), ["unset", "未設定"]].map(
              ([value, label]) => (
                <DropdownMenuRadioItem key={value} value={value}>
                  {label}
                </DropdownMenuRadioItem>
              ),
            )}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <ImplementConfirmDialog
        rows={confirming}
        pending={pending}
        onClose={() => setConfirming(null)}
        onConfirm={async () => {
          if (confirming) await apply(confirming, "implemented");
          setConfirming(null);
        }}
      />
    </>
  );
}
