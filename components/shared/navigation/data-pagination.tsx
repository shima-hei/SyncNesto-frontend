"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

type DataPaginationProps = {
  page: number;
  pageSize: number;
  maxPage?: number;
  currentCount: number;
  showCount?: boolean;
  isFetching?: boolean;
  isLoading?: boolean;
  onPageChange: (page: number) => void;
} & ({ total: number; hasMore?: never } | { total?: never; hasMore: boolean });

export function DataPagination({
  page,
  pageSize,
  maxPage,
  total,
  hasMore,
  currentCount,
  showCount = true,
  isFetching = false,
  isLoading = false,
  onPageChange,
}: DataPaginationProps) {
  const totalPages =
    total === undefined ? null : Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="@container/pages flex min-w-0 flex-col gap-2 text-sm text-muted-foreground sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      {showCount && (
        <span>
          {total === undefined ? "このページに" : total + "件中 "}
          {currentCount}件を表示
          {isFetching && !isLoading ? "・更新中" : ""}
        </span>
      )}
      <div className="flex min-w-0 flex-wrap items-center gap-2 sm:ml-auto @max-[14rem]/pages:grid @max-[14rem]/pages:w-full @max-[14rem]/pages:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          <ChevronLeftIcon
            data-icon="inline-start"
            className="@max-[8rem]/pages:hidden"
          />
          前へ
        </Button>
        <span className="@max-[14rem]/pages:col-span-2 @max-[14rem]/pages:row-start-1 @max-[14rem]/pages:text-center">
          {totalPages === null ? page + "ページ" : page + " / " + totalPages}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={
            (maxPage !== undefined && page >= maxPage) ||
            (totalPages === null ? !hasMore : page >= totalPages)
          }
          onClick={() => onPageChange(page + 1)}
        >
          次へ
          <ChevronRightIcon
            data-icon="inline-end"
            className="@max-[8rem]/pages:hidden"
          />
        </Button>
      </div>
    </div>
  );
}
