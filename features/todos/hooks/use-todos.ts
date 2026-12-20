"use client";

import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback } from "react";

import { listTodosProjectsProjectIdTodosGet as listTodos } from "@/lib/api/generated/todos/todos";
import type { ListTodosProjectsProjectIdTodosGetParams } from "@/lib/api/generated/model";

import { todoKeys } from "../lib/todo";

export const TODO_PAGE_SIZE = 500;

export function useTodos(
  projectId: number,
  params: ListTodosProjectsProjectIdTodosGetParams,
  enabled = true,
) {
  const fullParams = { page: 1, page_size: TODO_PAGE_SIZE, ...params };
  return useQuery({
    queryKey: todoKeys.list(projectId, fullParams),
    queryFn: ({ signal }) => listTodos(projectId, fullParams, { signal }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

// ToDoを変えたら、案件のToDo一覧とHOMEの件数を読み直す。
export function useRefreshTodos(projectId: number) {
  const cache = useQueryClient();
  return useCallback(
    () =>
      Promise.all([
        cache.invalidateQueries({ queryKey: todoKeys.all(projectId) }),
        cache.invalidateQueries({ queryKey: ["home"] }),
      ]),
    [cache, projectId],
  );
}
