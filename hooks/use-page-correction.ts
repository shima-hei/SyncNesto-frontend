"use client";

import { useEffect } from "react";
import { boundedPage } from "@/lib/navigation/page-bounds";

// Only correct a completed query for this page, never a previous page's data.
export function usePageCorrection(
  page: number,
  setPage: (next: (current: number) => number) => void,
  size: number,
  query: {
    total?: number;
    isFetching: boolean;
    isPlaceholderData?: boolean;
    error: unknown;
  },
) {
  const total =
    query.isFetching || query.isPlaceholderData || query.error
      ? undefined
      : query.total;
  const next = boundedPage(page, total, size);
  useEffect(() => {
    if (next !== page)
      setPage((current) => (current === page ? next : current));
  }, [page, next, setPage]);
  return next !== page;
}
