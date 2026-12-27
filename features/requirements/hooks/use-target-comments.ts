"use client";

import { useListTargetCommentsProjectsProjectIdCommentsGet } from "@/lib/api/generated/requirements/requirements";
import { commentReadState } from "@/lib/comments/read-state";

export function useTargetComments(
  projectId: number,
  targetType: string,
  targetId: number,
  options?: { enabled?: boolean },
) {
  const commentsQuery = useListTargetCommentsProjectsProjectIdCommentsGet(
    projectId,
    { target_type: targetType, target_id: targetId },
    {
      query: {
        enabled: options?.enabled ?? true,
        retry: false,
      },
    },
  );

  return {
    ...commentReadState(commentsQuery),
    isLoading: commentsQuery.isLoading,
    isFetching: commentsQuery.isFetching,
    error: commentsQuery.error,
    refetch: commentsQuery.refetch,
  };
}
