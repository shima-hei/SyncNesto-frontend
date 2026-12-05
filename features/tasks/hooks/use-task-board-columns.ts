"use client";

import { useState } from "react";
import { hashKey, useQueries, useQuery } from "@tanstack/react-query";
import {
  getListTasksProjectsProjectIdTasksGetQueryKey as taskListKey,
  listTasksProjectsProjectIdTasksGet as readTasks,
} from "@/lib/api/generated/tasks/tasks";
import type {
  ListTasksProjectsProjectIdTasksGetParams,
  TaskRead,
} from "@/lib/api/generated/model";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/error";
import { TASK_STATUS_OPTIONS } from "../constants/task-options";

const pageSize = 20;
const terminal = new Set<string>(["done", "cancelled"]);

type BoardColumn = {
  total: number;
  items: TaskRead[];
  child_counts?: Record<number, number>;
};

type BoardPreview = { columns: Record<string, BoardColumn | undefined> };

const readBoard = (
  projectId: number,
  signal: AbortSignal,
  params: ListTasksProjectsProjectIdTasksGetParams & {
    fold_completed: boolean;
  },
) =>
  apiClient<BoardPreview>(`/projects/${projectId}/tasks/board-preview`, {
    signal,
    params,
  });

const retryRead = (failureCount: number, error: unknown) =>
  failureCount < 1 && (!(error instanceof ApiError) || error.status >= 500);

function createQueue(size: number) {
  let active = 0;
  const waiters: (() => void)[] = [];
  return async <Result>(
    signal: AbortSignal,
    request: () => Promise<Result>,
  ) => {
    if (active >= size)
      await new Promise<void>((resolve) => waiters.push(resolve));
    else active++;
    try {
      signal.throwIfAborted();
      return await request();
    } finally {
      const next = waiters.shift();
      if (next) next();
      else active--;
    }
  };
}

export function useTaskBoardColumns(
  projectId: number,
  filters: ListTasksProjectsProjectIdTasksGetParams,
  collapsed: boolean,
  enabled = true,
) {
  const [request] = useState(() => createQueue(3));
  const scope = hashKey([projectId, filters, collapsed]);
  const [pagination, setPagination] = useState<{
    scope: string;
    pages: Record<string, number>;
  }>({ scope, pages: {} });
  if (pagination.scope !== scope) setPagination({ scope, pages: {} });
  const pages = pagination.scope === scope ? pagination.pages : {};
  const preview = useQuery({
    queryKey: [...taskListKey(projectId), "board-preview", filters, collapsed],
    queryFn: async ({ signal }) => {
      try {
        return await readBoard(projectId, signal, {
          ...filters,
          page_size: pageSize,
          fold_completed: collapsed,
        });
      } catch (error) {
        if (error instanceof ApiError && error.status === 404 && !error.code)
          return null;
        throw error;
      }
    },
    enabled,
    retry: retryRead,
  });
  const legacy = preview.isSuccess && preview.data === null;
  const statuses = TASK_STATUS_OPTIONS.filter(
    ({ value }) =>
      (!filters.status || filters.status === value) &&
      (!filters.statuses?.length || filters.statuses.includes(value)) &&
      !filters.exclude_statuses?.includes(value),
  );
  const descriptors = statuses.flatMap(({ value }) =>
    Array.from(
      { length: (pages[value] ?? 1) - (legacy ? 0 : 1) },
      (_, index) => ({
        ...filters,
        status: value,
        statuses: undefined,
        exclude_statuses: undefined,
        page: index + (legacy ? 1 : 2),
        page_size: collapsed && terminal.has(value) ? 1 : pageSize,
      }),
    ),
  );
  const results = useQueries({
    queries: descriptors.map((params) => ({
      queryKey: [...taskListKey(projectId, params), "board-column", legacy],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        request(signal, async (): Promise<BoardColumn> => {
          if (legacy) return readTasks(projectId, params, { signal });
          const result = await readBoard(projectId, signal, {
            ...params,
            fold_completed: false,
          });
          return result.columns[params.status] ?? { total: 0, items: [] };
        }),
      enabled: enabled && preview.isSuccess,
      retry: retryRead,
    })),
  });
  const columns = TASK_STATUS_OPTIONS.map(({ value }) => {
    const included = statuses.some((status) => status.value === value);
    const queries = results.filter(
      (_, index) => descriptors[index].status === value,
    );
    const isCollapsed = collapsed && terminal.has(value);
    const first = preview.data?.columns[value];
    const all = [
      ...(first?.items ?? []),
      ...queries.flatMap((result) => result.data?.items ?? []),
    ];
    const tasks = [...new Map(all.map((task) => [task.id, task])).values()];
    const childCounts = Object.assign(
      {},
      first?.child_counts,
      ...queries.map((result) => result.data?.child_counts),
    ) as Record<number, number | undefined>;
    const total = !included
      ? 0
      : preview.data
        ? (first?.total ?? 0)
        : queries[0]?.data?.total;
    const isFetching =
      included &&
      (preview.isFetching || queries.some((result) => result.isFetching));
    const stalePages =
      tasks.length !== all.length ||
      queries.some((result) => result.data && result.data.total !== total);
    const updatePage = (page: number) =>
      setPagination((previous) => ({
        scope,
        pages: {
          ...(previous.scope === scope ? previous.pages : {}),
          [value]: page,
        },
      }));
    return {
      value,
      total,
      tasks: isCollapsed ? [] : tasks,
      childCounts,
      pending: isFetching,
      error: included
        ? (preview.error ?? queries.find((result) => result.error)?.error)
        : undefined,
      stalePages,
      hasMore: !isCollapsed && total !== undefined && tasks.length < total,
      next: () => updatePage((pages[value] ?? 1) + 1),
      reset: () => {
        updatePage(1);
        if (legacy) void queries[0]?.refetch();
        else void preview.refetch();
      },
      retry: () => {
        if (preview.isError) void preview.refetch();
        queries
          .filter((result) => result.isError)
          .forEach((result) => void result.refetch());
      },
    };
  });
  return {
    columns,
    folded: columns
      .filter((column) => terminal.has(column.value))
      .every((column) => column.total !== undefined)
      ? columns
          .filter((column) => terminal.has(column.value))
          .reduce((sum, column) => sum + (column.total ?? 0), 0)
      : undefined,
    total: columns.every((column) => column.total !== undefined)
      ? columns.reduce((sum, column) => sum + (column.total ?? 0), 0)
      : undefined,
    tasks: columns.flatMap((column) => column.tasks),
  };
}
