"use client";

import {
  type QueryClient,
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback } from "react";

import {
  listTodosProjectsProjectIdTodosGet as listTodos,
  updateTodoProjectsProjectIdTodosTodoIdPatch as updateTodo,
} from "@/lib/api/generated/todos/todos";
import type {
  ListTodosProjectsProjectIdTodosGetParams,
  TodoRead,
} from "@/lib/api/generated/model";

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
export const refreshTodos = (cache: QueryClient, projectId: number) =>
  Promise.all([
    cache.invalidateQueries({ queryKey: todoKeys.all(projectId) }),
    cache.invalidateQueries({ queryKey: ["home"] }),
  ]);

export function useRefreshTodos(projectId: number) {
  const cache = useQueryClient();
  return useCallback(() => refreshTodos(cache, projectId), [cache, projectId]);
}

// 完了の切り替え。案件のToDo一覧とHOMEで共用する。
export function useSetTodoDone() {
  const cache = useQueryClient();
  return useCallback(
    async (
      projectId: number,
      todo: Pick<TodoRead, "id" | "version">,
      isDone: boolean,
    ) => {
      const saved = await updateTodo(projectId, todo.id, {
        version: todo.version,
        is_done: isDone,
      });
      await refreshTodos(cache, projectId);
      return saved;
    },
    [cache],
  );
}
