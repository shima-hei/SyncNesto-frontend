"use client";

import { Button } from "@/components/ui/button";
import { GridPastePreview } from "./grid-paste-preview";
import type { useEntityListPaste } from "./use-entity-list-paste";

type Paste = Omit<ReturnType<typeof useEntityListPaste>, "setSingleValues">;

export function EntityListPastePreview({
  paste,
  unit,
  target,
}: {
  paste: Paste;
  unit: string;
  target: string;
}) {
  const { preview } = paste;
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
