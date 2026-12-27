"use client";
import { useAuth } from "@/lib/auth/providers/auth-provider";
import { useTenant } from "@/lib/tenants/providers/tenant-provider";
import { activityHref } from "../lib/project-overview-links";
import { useQuery } from "@tanstack/react-query";
import type { ProjectActivity } from "@/lib/api/generated/model";
import { listRequirementChangeLogsProjectsProjectIdChangeLogsGet } from "@/lib/api/generated/requirements/requirements";
import {
  needsRequirementTarget,
  requirementTarget,
  requirementTargetRange,
  requirementTargets,
} from "../lib/activity-requirements";

export function useActivityTargets(
  projectId: number,
  items: ProjectActivity[],
  enabled = true,
) {
  const { tenant } = useTenant();
  const { user } = useAuth();
  const range = requirementTargetRange(items);
  const targets = useQuery({
    queryKey: [
      "activity-requirement-targets",
      tenant?.id,
      user?.id,
      projectId,
      range,
    ],
    enabled: Boolean(range && tenant && user && enabled),
    retry: false,
    queryFn: async ({ signal }) =>
      requirementTargets(
        await listRequirementChangeLogsProjectsProjectIdChangeLogsGet(
          projectId,
          range,
          { signal },
        ),
      ),
  });

  return targets.isError ? [] : targets.data;
}

export function activityDestination(
  projectId: number,
  item: ProjectActivity,
  targets: ReturnType<typeof useActivityTargets>,
) {
  const ambiguous = needsRequirementTarget(item);
  if (ambiguous && !targets) return { href: null, fallback: false };
  const type =
    ambiguous && targets ? requirementTarget(item, targets) : undefined;
  const href = activityHref(projectId, item);
  return {
    href: type === "requirement" ? href + "/items/" + item.target_id : href,
    fallback: ambiguous && !type,
  };
}
