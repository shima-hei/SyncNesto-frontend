"use client";

import { useListTaskCommentsTasksTaskIdCommentsGet } from "@/lib/api/generated/tasks/tasks";
import { commentReadState } from "@/lib/comments/read-state";

export function useTaskComments(taskId: number) {
  const commentsQuery = useListTaskCommentsTasksTaskIdCommentsGet(taskId, {
    query: {
      retry: false,
    },
  });

  return {
    ...commentReadState(commentsQuery),
    isLoading: commentsQuery.isLoading,
    isFetching: commentsQuery.isFetching,
    refetch: commentsQuery.refetch,
    error: commentsQuery.error,
  };
}
