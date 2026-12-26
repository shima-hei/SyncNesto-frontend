"use client";

import { useQuery } from "@tanstack/react-query";
import type { CurrentProjectRoleRead } from "@/lib/api/generated/model";
import {
  getReadCurrentProjectRoleProjectsProjectIdMeGetQueryKey as roleKey,
  readCurrentProjectRoleProjectsProjectIdMeGet as readRole,
} from "@/lib/api/generated/projects/projects";
import { ApiError } from "@/lib/api/error";

function denied(error: unknown) {
  return error instanceof ApiError && [401, 403, 404].includes(error.status);
}

export function useCurrentProjectRole(projectId: number, enabled = true) {
  const projectRoleQuery = useQuery<CurrentProjectRoleRead | null>({
    queryKey: roleKey(projectId),
    queryFn: async ({ client, queryKey, signal }) => {
      try {
        return await readRole(projectId, { signal });
      } catch (error) {
        // 拒否後の再試行が通信エラーでも、以前の権限を復活させない。
        if (!signal.aborted && denied(error)) {
          client.setQueryData<CurrentProjectRoleRead | null>(
            queryKey,
            (previous) => (previous ? null : undefined),
          );
        }
        throw error;
      }
    },
    retry: false,
    enabled,
  });

  return {
    currentProjectRole: denied(projectRoleQuery.error)
      ? null
      : (projectRoleQuery.data ?? null),
    isLoading: projectRoleQuery.isLoading,
    error: projectRoleQuery.error,
    refetch: projectRoleQuery.refetch,
    isFetching: projectRoleQuery.isFetching,
  };
}
