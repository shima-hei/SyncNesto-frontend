"use client";

import type { ReactNode } from "react";
import { EntityTitleEditor } from "@/components/shared/grids/grid-title-editor";
import { GridPastePreview } from "@/components/shared/grids/grid-paste-preview";
import { Button } from "@/components/ui/button";
import type { useRequirementGridPaste } from "../../hooks/use-requirement-grid-paste";
import type { RequirementGridRow } from "../../lib/requirement-grid-paste";

type Paste = ReturnType<typeof useRequirementGridPaste>;

export function RequirementGridTitle<Row extends RequirementGridRow>({
  item,
  canUpdate,
  paste,
  read,
  save,
  refresh,
  moveByTab,
  children,
}: {
  item: Row;
  canUpdate: boolean;
  paste: Paste;
  read: (id: number) => Promise<Row>;
  save: (title: string, version: number) => Promise<Row>;
  refresh: (row: Row) => Promise<void>;
  moveByTab: (backward: boolean) => void;
  children: ReactNode;
}) {
  const single = paste.single?.row.id === item.id ? paste.single : undefined;
  if (!canUpdate)
    return <div className="min-w-0 whitespace-normal">{children}</div>;
  return (
    <EntityTitleEditor
      node={item}
      maxLength={255}
      saveTitle={save}
      readTitle={() => read(item.id)}
      onSave={refresh}
      onTab={moveByTab}
      pasteEdit={
        single?.values.title
          ? { after: single.values.title, version: single.row.version }
          : undefined
      }
      onPasteClose={paste.close}
    >
      {children}
    </EntityTitleEditor>
  );
}

export function RequirementGridPastePreview({
  paste,
  unit,
}: {
  paste: Paste;
  unit: "要件" | "定義書";
}) {
  const { preview } = paste;
  const target = unit === "要件" ? "要件名・優先度" : "要件定義書名";
  return (
    <>
      <GridPastePreview
        cellCount={preview?.cellCount}
        description={
          preview
            ? `変更候補${preview.rows.length - preview.errorCount}、エラー${preview.errorCount}。空欄${preview.blankCount}、同じ値${preview.unchangedCount}は変更しません。${target}が対象です。`
            : ""
        }
        rows={preview?.rows}
        pending={paste.pending}
        onClose={paste.close}
        restoreFocus={paste.restoreFocus}
        onApply={() => void paste.apply()}
        approveDisabled={!!preview?.errorCount}
        partialSave={
          preview && !preview.errorCount && preview.changes.length > 1
            ? {
                unit,
                accepted: paste.allowPartial,
                onChange: paste.setAllowPartial,
              }
            : undefined
        }
      />
      {paste.status && (
        <p role="status" className="mb-2 text-sm wrap-anywhere">
          {paste.status}
        </p>
      )}
      {paste.unknown && (
        <Button
          size="sm"
          variant="outline"
          className="mb-2"
          disabled={paste.pending}
          onClick={() => void paste.reconcile()}
        >
          保存結果を照合
        </Button>
      )}
    </>
  );
}
