"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MutationFeedback } from "@/components/shared/forms/mutation-feedback";

export type GridPastePreviewRow = {
  key: string;
  label: string;
  before: string;
  after: string;
  error?: string;
};

export function GridPastePreview({
  title = "貼り付け内容を確認",
  description,
  rows,
  pageKey,
  cellCount,
  applyLabel = "変更を反映",
  pending,
  pendingLabel,
  onClose,
  onApply,
  restoreFocus,
  feedback,
  options,
  partialSave,
  approveDisabled,
}: {
  title?: string;
  description: string;
  rows?: GridPastePreviewRow[];
  pageKey?: string;
  cellCount?: number;
  applyLabel?: string;
  pending?: boolean;
  pendingLabel?: string;
  onClose: () => void;
  onApply: () => void;
  restoreFocus?: () => void;
  feedback?: ReactNode;
  options?: ReactNode;
  partialSave?: {
    unit: string;
    accepted: boolean;
    onChange: (accepted: boolean) => void;
  };
  approveDisabled?: boolean;
}) {
  return (
    <Dialog
      open={!!rows}
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent
        showCloseButton={!pending}
        className={cn(
          "flex max-h-[calc(100dvh-2rem)] flex-col overflow-y-auto [@media(max-height:30rem)]:gap-2",
          (options || partialSave) && "sm:max-w-xl",
        )}
        onCloseAutoFocus={
          restoreFocus
            ? (event) => {
                event.preventDefault();
                restoreFocus();
              }
            : undefined
        }
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {cellCount ?? rows?.length ?? 0}セル · {description}
          </DialogDescription>
        </DialogHeader>
        {options}
        {partialSave && (
          <label className="flex items-start gap-2 text-sm">
            <input
              className="mt-1 size-4 shrink-0 accent-primary"
              type="checkbox"
              checked={partialSave.accepted}
              disabled={pending || approveDisabled}
              onChange={(event) => partialSave.onChange(event.target.checked)}
            />
            {partialSave.unit}ごとに保存し、失敗時はそれまでの保存を保持する
          </label>
        )}
        <div
          key={pageKey}
          className="max-h-[48dvh] overflow-auto [@media(max-height:30rem)]:min-h-16"
          tabIndex={0}
          role="region"
          aria-label="貼り付ける変更"
        >
          <table className="w-full table-fixed text-left text-sm">
            <thead className="sticky top-0 bg-background">
              <tr>
                <th scope="col">対象</th>
                <th scope="col">前</th>
                <th scope="col">後</th>
              </tr>
            </thead>
            <tbody>
              {rows?.map((row) => (
                <tr key={row.key} className="border-t align-top">
                  <th
                    scope="row"
                    className="p-1 text-start font-medium wrap-anywhere"
                  >
                    {row.label}
                  </th>
                  <td className="p-1 whitespace-pre-wrap wrap-anywhere">
                    {row.before || "未入力"}
                  </td>
                  <td className="p-1 whitespace-pre-wrap wrap-anywhere">
                    {row.after}
                    {row.error && (
                      <p className="text-(--status-danger-fg)">{row.error}</p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <DialogFooter className="[@media(max-height:30rem)]:min-[30rem]:flex-row [@media(max-height:30rem)]:min-[30rem]:flex-wrap [@media(max-height:30rem)]:min-[30rem]:justify-end">
          {feedback}
          {pending && <MutationFeedback state="pending" label={pendingLabel} />}
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={onClose}
          >
            取消
          </Button>
          <Button
            type="button"
            disabled={
              !rows?.length ||
              pending ||
              approveDisabled ||
              (partialSave && !partialSave.accepted)
            }
            onClick={onApply}
          >
            {applyLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
