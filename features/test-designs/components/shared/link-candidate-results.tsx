"use client";

import { useId, type ReactNode } from "react";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { Button } from "@/components/ui/button";

type CandidatePage<T> = {
  items: T[];
  page: number;
  page_size: number;
  total: number;
};

// Pagination counts all matches. Only the current page can be checked
// against the links already present on this item or execution.
export function LinkCandidateResults<T extends { id: number }>({
  name,
  result,
  existing,
  disabled,
  onRetry,
  onPageChange,
  renderCandidate,
  actionLabel,
  describeAction,
  onLink,
}: {
  name: string;
  result: {
    data?: CandidatePage<T>;
    isError: boolean;
    error: unknown;
    isFetching: boolean;
  };
  existing: ReadonlySet<number>;
  disabled: boolean;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  renderCandidate: (row: T) => ReactNode;
  actionLabel: string;
  describeAction?: (row: T) => string;
  onLink: (row: T) => void;
}) {
  const id = useId();
  if (result.isError) {
    return (
      <DataLoadError
        resourceName={`${name}の候補`}
        error={result.error}
        isRetrying={result.isFetching}
        onRetry={onRetry}
      />
    );
  }
  if (!result.data) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {name}を検索中…
      </p>
    );
  }
  const { items, page, page_size: pageSize, total } = result.data;
  const available = items.filter((row) => !existing.has(row.id));
  return (
    <>
      <p role="status" className="text-sm text-muted-foreground">
        {total === 0
          ? `該当する${name}はありません。`
          : !items.length
            ? `このページには${name}がありません。`
            : !available.length
              ? `このページの${name}はすべて紐付け済みです。`
              : `検索結果 ${total}件のうち、このページで紐付け可能な${name}は${available.length}件です。`}
      </p>
      {available.length > 0 && (
        <ul
          aria-label={`紐付け可能な${name}`}
          className="max-h-64 divide-y overflow-y-auto"
        >
          {available.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
            >
              <div
                id={`${id}-${row.id}`}
                className="min-w-0 flex-[1_1_9rem] wrap-anywhere"
              >
                {renderCandidate(row)}
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="transition-none"
                disabled={disabled || result.isFetching}
                aria-describedby={`${id}-${row.id}`}
                aria-label={describeAction?.(row)}
                onClick={() => onLink(row)}
              >
                {actionLabel}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {(page > 1 || total > pageSize) && (
        <DataPagination
          page={page}
          pageSize={pageSize}
          currentCount={items.length}
          total={total}
          showCount={false}
          onPageChange={onPageChange}
        />
      )}
    </>
  );
}
