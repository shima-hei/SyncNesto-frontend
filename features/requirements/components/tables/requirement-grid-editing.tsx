"use client";

import type { ReactNode } from "react";
import { GridTitleEditor } from "@/components/shared/grids/grid-title-editor";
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
  const link = (
    <div className="min-w-0 flex-1 whitespace-normal">{children}</div>
  );
  if (!canUpdate) return link;
  return (
    <div className="flex min-w-0 max-w-(--entity-title-width) items-start gap-1">
      <GridTitleEditor
        explicit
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
        {link}
      </GridTitleEditor>
    </div>
  );
}

export function RequirementGridPastePreview({
  paste,
  unit,
}: {
  paste: Paste;
  unit: "要件" | "定義書";
}) {
  return (
    <>
      <GridPastePreview
        description={
          unit === "要件"
            ? "要件名と優先度が対象です。空欄は変更しません。"
            : "要件定義書名が対象です。空欄は変更しません。"
        }
        rows={paste.preview?.rows}
        pending={paste.pending}
        onClose={paste.close}
        restoreFocus={paste.restoreFocus}
        onApply={() => void paste.apply()}
        approveDisabled={paste.preview?.rows.some(({ error }) => error)}
        partialSave={
          paste.preview && paste.preview.changes.length > 1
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
