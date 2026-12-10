"use client";

import type { ReactNode } from "react";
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
  cellCount,
  applyLabel = "変更を反映",
  pending,
  onClose,
  onApply,
  restoreFocus,
  feedback,
  options,
  approveDisabled,
}: {
  title?: string;
  description: string;
  rows?: GridPastePreviewRow[];
  cellCount?: number;
  applyLabel?: string;
  pending?: boolean;
  onClose: () => void;
  onApply: () => void;
  restoreFocus?: () => void;
  feedback?: ReactNode;
  options?: ReactNode;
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
        className={options ? "sm:max-w-xl" : undefined}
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
        <div
          className="max-h-[48dvh] overflow-auto"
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
        <DialogFooter>
          {feedback}
          {pending && <MutationFeedback state="pending" />}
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
            disabled={!rows?.length || pending || approveDisabled}
            onClick={onApply}
          >
            {applyLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
