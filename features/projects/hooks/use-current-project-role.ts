"use client";

import { useReadCurrentProjectRoleProjectsProjectIdMeGet } from "@/lib/api/generated/projects/projects";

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

  return {
    currentProjectRole: projectRoleQuery.data ?? null,
    isLoading: projectRoleQuery.isLoading,
    error: projectRoleQuery.error,
    refetch: projectRoleQuery.refetch,
    isFetching: projectRoleQuery.isFetching,
  };
}
