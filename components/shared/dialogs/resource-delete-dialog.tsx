"use client";

import { useLayoutEffect, useRef } from "react";
import { ConfirmDialog } from "./confirm-dialog";

type ResourceDeleteDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resourceName: string;
  description?: string;
  isPending?: boolean;
  returnFocus?: () => HTMLElement | null;
  onConfirm: () => Promise<void> | void;
};

export function ResourceDeleteDialog({
  open,
  onOpenChange,
  resourceName,
  description,
  isPending = false,
  returnFocus,
  onConfirm,
}: ResourceDeleteDialogProps) {
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!open || returnFocus) return;
    // メニューから開く場合は、消える項目の代わりに親ボタンを指定する。
    const active = document.activeElement;
    opener.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
  }, [open, returnFocus]);

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`${resourceName}を削除しますか`}
      description={
        description ??
        "削除すると元に戻せません。内容を確認してから実行してください。"
      }
      confirmLabel="削除"
      destructive
      isPending={isPending}
      returnFocus={returnFocus ?? (() => opener.current)}
      onConfirm={onConfirm}
    />
  );
}
