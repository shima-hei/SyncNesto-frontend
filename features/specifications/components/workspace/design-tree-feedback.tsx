"use client";

import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/error";

export function deniedTreeRead(error: unknown) {
  return error instanceof ApiError && [401, 403].includes(error.status);
}

export function DesignTreeStatus({
  query,
}: {
  query: {
    isPending: boolean;
    error: unknown;
    refetch: () => Promise<unknown>;
    isFetching: boolean;
  };
}) {
  if (query.isPending)
    return (
      <p role="status" className="p-1 text-xs">
        探索を読み込み中…
      </p>
    );
  if (deniedTreeRead(query.error))
    return (
      <p role="alert" className="p-1 text-xs text-muted-foreground">
        探索を表示する権限がありません
      </p>
    );
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className="h-auto whitespace-normal text-start"
      disabled={query.isFetching}
      onClick={() => void query.refetch()}
    >
      探索の取得に失敗しました。再試行
    </Button>
  );
}

export function DesignTreeCount({
  total,
  loaded,
  empty,
}: {
  total: number;
  loaded: number;
  empty: string;
}) {
  return (
    <p role="status" className="p-1 text-xs tabular-nums text-muted-foreground">
      {total === 0
        ? empty
        : loaded === total
          ? total + "件"
          : total + "件中" + loaded + "件を取得"}
    </p>
  );
}

export function DesignTreeMore({
  query,
}: {
  query: {
    isFetching: boolean;
    isFetchingNextPage: boolean;
    isFetchNextPageError: boolean;
    fetchNextPage: () => Promise<unknown>;
  };
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      disabled={query.isFetching}
      onClick={() => void query.fetchNextPage()}
    >
      {query.isFetchingNextPage
        ? "取得中…"
        : query.isFetchNextPageError
          ? "続きを再取得"
          : "続きを表示"}
    </Button>
  );
}
