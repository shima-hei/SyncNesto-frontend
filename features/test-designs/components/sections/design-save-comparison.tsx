"use client";

import { useMemo, useRef, useState } from "react";
import { GridChangeComparison } from "@/components/shared/grids/grid-change-comparison";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { compareDesignEdits } from "../../lib/design-conflict";
import type { Design } from "../../lib/design";

const pageSize = 6;

export function DesignSaveComparison({
  saved,
  input,
  latest,
  baseAvailable,
}: {
  saved: Design;
  input: Design;
  latest: Design;
  baseAvailable: boolean;
}) {
  const [page, setPage] = useState(1);
  const scroll = useRef<HTMLDivElement>(null);
  const comparison = useMemo(
    () => compareDesignEdits(saved, input, latest, baseAvailable),
    [saved, input, latest, baseAvailable],
  );
  const fields = comparison.fields.slice(
    (page - 1) * pageSize,
    page * pageSize,
  );
  return (
    <div className="min-w-0 space-y-2">
      {comparison.fields.length > pageSize && (
        <span role="status" className="sr-only">
          変更箇所 {comparison.fields.length}件中 {(page - 1) * pageSize + 1}〜
          {(page - 1) * pageSize + fields.length}件目
        </span>
      )}
      {!baseAvailable && (
        <p className="text-muted-foreground">
          編集開始時の版が手元にないため、復元した入力と最新版を比較しています。
        </p>
      )}
      {fields.length ? (
        <div
          ref={scroll}
          role="region"
          aria-label="設計書の変更箇所"
          tabIndex={0}
          className="max-h-[42dvh] overflow-y-auto overscroll-contain rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
        >
          <GridChangeComparison
            comparison={{ ...comparison, fields }}
            showFieldLabels
          />
        </div>
      ) : (
        <p>比較できる項目では、自分の入力と最新版に違いはありません。</p>
      )}
      {comparison.fields.length > pageSize && (
        <DataPagination
          page={page}
          pageSize={pageSize}
          total={comparison.fields.length}
          currentCount={fields.length}
          onPageChange={(next) => {
            if (scroll.current) {
              scroll.current.scrollTop = 0;
              scroll.current.focus();
            }
            setPage(next);
          }}
        />
      )}
    </div>
  );
}
