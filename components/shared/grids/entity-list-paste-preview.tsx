"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GridPastePreview } from "./grid-paste-preview";
import { GridChangeComparison } from "./grid-change-comparison";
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
  const [saved, setSaved] = useState(0);
  const total = preview?.changes.length ?? 0;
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
        pendingLabel={
          total > 1 ? `保存中… ${total}件中${saved}件完了` : undefined
        }
        onClose={paste.close}
        restoreFocus={paste.restoreFocus}
        onApply={() => {
          setSaved(0);
          void paste.apply(setSaved);
        }}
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
      {paste.comparison && (
        <GridChangeComparison comparison={paste.comparison} />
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
