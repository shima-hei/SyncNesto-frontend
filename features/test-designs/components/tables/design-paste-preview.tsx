"use client";

import { useMemo, useRef, useState } from "react";
import { GridPastePreview } from "@/components/shared/grids/grid-paste-preview";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import {
  pastePage,
  pastePageSize,
  reviewDesignPaste,
  type PasteGrid,
} from "../../lib/design-paste";
import type { CellEdit } from "./design-grid";

type Props = PasteGrid & {
  readOnly: boolean;
  onEdit: (edits: CellEdit[], requiredRows: number) => void;
  onClose: () => void;
  restoreFocus: () => void;
};

export function DesignPastePreview({
  cells,
  sheet,
  rows,
  columns,
  layout,
  appendRow,
  readOnly,
  onEdit,
  onClose,
  restoreFocus,
}: Props) {
  const [page, setPage] = useState(1);
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [clearBlanks, setClearBlanks] = useState(false);
  const range = useRef<HTMLSpanElement>(null);
  const { targets, errors, stale } = useMemo(
    () =>
      reviewDesignPaste(
        { cells, sheet, rows, columns, layout, appendRow },
        clearBlanks,
      ),
    [cells, sheet, rows, columns, layout, appendRow, clearBlanks],
  );
  const visible = errorsOnly ? errors : cells;
  const preview = pastePage(visible, page, clearBlanks);
  const start = (page - 1) * pastePageSize;
  const disabled = readOnly || !targets.length || errors.length > 0 || stale;

  return (
    <GridPastePreview
      rows={preview}
      pageKey={`${page}-${errorsOnly}-${clearBlanks}`}
      cellCount={cells.length}
      description="反映先は編集中の設計書です"
      applyLabel="下書きに反映"
      approveDisabled={disabled}
      onApply={() => {
        if (disabled) return;
        onEdit(
          targets.map(({ edit }) => edit),
          Math.max(rows.length, targets.at(-1)!.edit.row + 1),
        );
        onClose();
      }}
      onClose={onClose}
      restoreFocus={restoreFocus}
      options={
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2">
              <input
                className="size-4 accent-primary"
                type="checkbox"
                checked={clearBlanks}
                onChange={(event) => {
                  setClearBlanks(event.target.checked);
                  setErrorsOnly(false);
                  setPage(1);
                }}
              />
              空欄の貼り付けで値を消去
            </label>
            {errors.length > 0 && (
              <label className="flex items-center gap-2 text-(--status-danger-fg)">
                <input
                  className="size-4 accent-primary"
                  type="checkbox"
                  checked={errorsOnly}
                  onChange={(event) => {
                    setErrorsOnly(event.target.checked);
                    setPage(1);
                  }}
                />
                エラーのみ（{errors.length}件）
              </label>
            )}
          </div>
          {cells.length > pastePageSize && (
            <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[max-content_minmax(0,1fr)]">
              <span
                ref={range}
                tabIndex={-1}
                role="status"
                className="text-muted-foreground"
              >
                {errorsOnly ? "エラー " : ""}
                {start + 1}〜{start + preview.length} / {visible.length}セル
              </span>
              {visible.length > pastePageSize && (
                <DataPagination
                  page={page}
                  pageSize={pastePageSize}
                  total={visible.length}
                  currentCount={preview.length}
                  showCount={false}
                  onPageChange={(next) => {
                    setPage(next);
                    range.current?.focus();
                  }}
                />
              )}
            </div>
          )}
        </div>
      }
      feedback={
        stale ? (
          <p className="mr-auto text-sm" role="alert">
            貼り付け先が変わりました。取り消して選び直してください。
          </p>
        ) : errors.length > 0 ? (
          <p className="mr-auto text-sm text-(--status-danger-fg)" role="alert">
            貼り付けできないセルが {errors.length} 件あります。
          </p>
        ) : !targets.length ? (
          <p className="mr-auto text-sm" role="status">
            反映する値がありません。
          </p>
        ) : undefined
      }
    />
  );
}
