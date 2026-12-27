"use client";

import { useReadTaskTasksTaskIdGet } from "@/lib/api/generated/tasks/tasks";

export function useTask(taskId: number | null | undefined) {
  const taskQuery = useReadTaskTasksTaskIdGet(taskId ?? 0, {
    query: {
      enabled: Boolean(taskId),
      retry: false,
    },
  });

  return {
    task: taskQuery.data ?? null,
    isLoading: taskQuery.isLoading,
    error: taskQuery.error,
    isFetching: taskQuery.isFetching,
    refetch: taskQuery.refetch,
  };
}

export function useProjectTask(
  projectId: number,
  taskId: number | null | undefined,
) {
  const query = useTask(taskId);
  const task = query.task;
  return {
    ...query,
    task:
      !query.error &&
      task &&
      task.id === taskId &&
      task.project_id === projectId
        ? task
        : null,
  };
}
