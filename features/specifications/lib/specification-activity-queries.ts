import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { listComments, listRevisions } from "./api";
import { specificationKeys } from "./specification";

const pageSize = 100;

export function specificationComments(projectId: number, id: number) {
  return infiniteQueryOptions({
    queryKey: [...specificationKeys.detail(projectId, id), "comments"],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      listComments(projectId, id, { page: pageParam, page_size: pageSize }),
    getNextPageParam: (last, pages) =>
      last.length === pageSize ? pages.length + 1 : undefined,
    retry: false,
  });
}

export function specificationHistory(projectId: number, id: number) {
  return queryOptions({
    queryKey: [...specificationKeys.detail(projectId, id), "history"],
    queryFn: () => listRevisions(projectId, id),
    retry: false,
  });
}
