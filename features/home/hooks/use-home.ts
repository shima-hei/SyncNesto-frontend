"use client";

import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/providers/auth-provider";
import { readHomeProjectsHomeProjectsGet } from "@/lib/api/generated/home/home";

const HOME_PROJECT_LIMIT = 3;

export function useHomeProjects(timezone: string) {
  const { user } = useAuth();
  return useQuery({
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    queryKey: ["home", user?.id, "projects", timezone],
    queryFn: ({ signal }) =>
      readHomeProjectsHomeProjectsGet(
        { timezone, limit: HOME_PROJECT_LIMIT },
        { signal },
      ),
    enabled: Boolean(user),
  });
}
