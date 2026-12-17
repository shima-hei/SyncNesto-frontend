"use client";

import { useAuth } from "@/features/auth/providers/auth-provider";
import { useCurrentProjectRole } from "./use-current-project-role";

// 親が照会中・拒否の場合は null。指定のない画面だけここで照会する。
export function useArtifactActionVisibility(
  projectId: number,
  projectRoleKey?: string | null,
) {
  const { user } = useAuth();
  const { currentProjectRole } = useCurrentProjectRole(
    projectId,
    projectRoleKey === undefined,
  );
  const role =
    projectRoleKey === undefined
      ? currentProjectRole?.role?.key
      : projectRoleKey;
  return (
    user?.user_type === "internal" &&
    !user.demo &&
    (role === "project_admin" || role === "manager")
  );
}
