"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDownIcon } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/shared/display/status-badge";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getApiErrorMessage } from "@/lib/messages/api-error-message";
import type { SpecificationRead } from "@/lib/api/generated/model";
import { updateImplementationStatus } from "../../lib/api";
import {
  implementationLabel,
  implementationLabels,
  implementationValue,
  type ImplementationStatus,
} from "../../lib/implementation-status";
import { specificationKeys } from "../../lib/specification";
import { designKey } from "../../lib/workspace";

const tones = {
  not_implemented: "neutral",
  implemented: "success",
  deprecated: "danger",
} as const;

export function DesignImplementationBadge({
  status,
}: {
  status: ImplementationStatus | null | undefined;
}) {
  if (!status)
    return <span className="text-xs text-muted-foreground">未設定</span>;
  return (
    <StatusBadge tone={tones[status]}>
      {implementationLabels[status]}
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
    <DesignImplementationBadge status={status} />
  ) : null;
}

/** 1件または選択した複数の設計を、同じ実装状態にそろえる。 */
export function DesignImplementationMenu({
  projectId,
  ids,
  current,
  bulk,
  disabled = false,
  allowOpen,
  onBusy,
}: {
  projectId: number;
  ids: number[];
  current?: ImplementationStatus | null;
  /** 複数選択の操作として、選択バーの見た目に合わせて表示する。 */
  bulk?: "outline" | "ghost";
  disabled?: boolean;
  allowOpen?: () => boolean;
  onBusy?: (busy: boolean) => void;
}) {
  const cache = useQueryClient();
  const busy = useRef(false);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function change(value: string) {
    if (busy.current || !ids.length) return;
    const status = implementationValue(value);
    if (!bulk && status === (current ?? null)) return;
    busy.current = true;
    setPending(true);
    onBusy?.(true);
    try {
      const saved = await updateImplementationStatus(projectId, {
        specification_ids: ids,
        implementation_status: status,
      });
      // 版が変わらないため、編集中の下書きはそのまま続けられる。
      for (const row of saved)
        cache.setQueryData<SpecificationRead>(
          specificationKeys.detail(projectId, row.id),
          (previous) =>
            previous && {
              ...previous,
              implementation_status: row.implementation_status,
            },
        );
      toast.success(
        bulk
          ? `${saved.length}件の実装状態を「${implementationLabel(status)}」にしました。`
          : `実装状態を「${implementationLabel(status)}」にしました。`,
      );
    } catch (error) {
      toast.error(
        mutationFailure(error) === "unknown"
          ? "実装状態の保存結果を確認できませんでした。表示を読み込み直して確認してください。"
          : getApiErrorMessage(error),
      );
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

  return (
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
          variant={bulk ?? "ghost"}
          className={bulk ? undefined : "px-1"}
          disabled={disabled || pending || !ids.length}
          aria-label={
            bulk
              ? "実装状態を変更"
              : `実装状態を変更（現在：${implementationLabel(current)}）`
          }
        >
          {bulk ? (
            bulk === "ghost" ? (
              "実装状態"
            ) : (
              "実装状態を変更"
            )
          ) : current ? (
            <DesignImplementationBadge status={current} />
          ) : (
            <span className="text-xs text-muted-foreground">
              実装状態：未設定
            </span>
          )}
          {!bulk && <ChevronDownIcon aria-hidden />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup
          aria-label="実装状態"
          value={bulk ? "" : (current ?? "unset")}
          onValueChange={(value) => void change(value)}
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
  );
}
