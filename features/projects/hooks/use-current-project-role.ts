"use client";

import { useReadCurrentProjectRoleProjectsProjectIdMeGet } from "@/lib/api/generated/projects/projects";
import { ApiError } from "@/lib/api/error";

export function useCurrentProjectRole(projectId: number, enabled = true) {
  const projectRoleQuery = useReadCurrentProjectRoleProjectsProjectIdMeGet(
    projectId,
    {
      query: {
        retry: false,
        enabled,
      },
    },
  );

  // 再取得を拒否された場合、直前の成功データを操作の表示判定に使わない。
  const denied =
    projectRoleQuery.error instanceof ApiError &&
    [401, 403, 404].includes(projectRoleQuery.error.status);
  return {
    currentProjectRole: denied ? null : (projectRoleQuery.data ?? null),
    isLoading: projectRoleQuery.isLoading,
    error: projectRoleQuery.error,
    refetch: projectRoleQuery.refetch,
    isFetching: projectRoleQuery.isFetching,
  };
}
