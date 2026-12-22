"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/providers/auth-provider";
import {
  readHomeProjectsHomeProjectsGet,
  readHomeQaTodoHomeQaTodoGet,
  readHomeRequirementWorkHomeRequirementWorkGet,
  readHomeTasksHomeTasksGet,
} from "@/lib/api/generated/home/home";

const queryOptions = {
  staleTime: 30_000,
  refetchInterval: 60_000,
  refetchIntervalInBackground: false,
  refetchOnWindowFocus: true,
};

export const HOME_WORK_LIMIT = 10;
export const HOME_PROJECT_LIMIT = 3;
const TODO_WITHIN_DAYS = 7;

export function useHomeTasks(timezone: string) {
  const { user } = useAuth();
  return useQuery({
    ...queryOptions,
    queryKey: ["home", user?.id, "tasks", timezone],
    queryFn: ({ signal }) =>
      readHomeTasksHomeTasksGet(
        { timezone, limit: HOME_WORK_LIMIT },
        { signal },
      ),
    enabled: Boolean(user),
  });
}

// ToDo・Q&Aはタスクと別のAPIにし、取得失敗をセクションごとに分ける。
// kindは一覧だけを絞る。件数はどのkindでも同じ。
export function useHomeQaTodo(timezone: string, kind?: "todo" | "qa") {
  const { user } = useAuth();
  return useQuery({
    ...queryOptions,
    queryKey: ["home", user?.id, "qa-todo", timezone, kind ?? "all"],
    queryFn: ({ signal }) =>
      readHomeQaTodoHomeQaTodoGet(
        {
          timezone,
          limit: HOME_WORK_LIMIT,
          todo_within_days: TODO_WITHIN_DAYS,
          kind,
        },
        { signal },
      ),
    enabled: Boolean(user),
  });
}

export function useHomeProjects(timezone: string) {
  const { user } = useAuth();
  return useQuery({
    ...queryOptions,
    queryKey: ["home", user?.id, "projects", timezone],
    queryFn: ({ signal }) =>
      readHomeProjectsHomeProjectsGet(
        { timezone, limit: HOME_PROJECT_LIMIT },
        { signal },
      ),
    enabled: Boolean(user),
  });
}

export function useHomeRequirementWork(
  timezone: string,
  page: number,
  enabled: boolean,
) {
  const { user } = useAuth();
  return useQuery({
    ...queryOptions,
    queryKey: ["home", "requirement-work", user?.id, timezone, page],
    queryFn: ({ signal }) =>
      readHomeRequirementWorkHomeRequirementWorkGet(
        { timezone, page, page_size: HOME_WORK_LIMIT },
        { signal },
      ),
    placeholderData: keepPreviousData,
    enabled: Boolean(user) && enabled,
  });
}
