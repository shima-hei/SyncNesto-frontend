"use client";

import { useQuery } from "@tanstack/react-query";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import { useProject } from "@/features/projects/hooks/use-project";
import { readSpecification } from "../lib/api";
import { specificationKeys } from "../lib/specification";
import { SpecificationPage } from "./specification-page";
import { SpecificationsWorkspace } from "./specifications-page";

export function DesignDetailRoute({
  projectId,
  id,
}: {
  projectId: number;
  id: number;
}) {
  // 読み込み中から詳細表示まで、同じ案件と権限の購読を維持する。
  const { project } = useProject(projectId);
  const role = useCurrentProjectRole(projectId);
  const detail = useQuery({
    queryKey: specificationKeys.detail(projectId, id),
    queryFn: () => readSpecification(projectId, id),
    retry: false,
  });

  if (!detail.data)
    return <SpecificationPage projectId={projectId} id={id} routeRole={role} />;

  return (
    <SpecificationsWorkspace
      projectId={projectId}
      project={project}
      detail={{ id, kind: detail.data.kind, role }}
    />
  );
}
