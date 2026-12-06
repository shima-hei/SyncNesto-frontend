"use client";

import { useQuery } from "@tanstack/react-query";
import { readSpecification } from "../lib/api";
import { specificationKeys } from "../lib/specification";
import { SpecificationPage } from "./specification-page";
import { SpecificationsPage } from "./specifications-page";

export function DesignDetailRoute({
  projectId,
  id,
}: {
  projectId: number;
  id: number;
}) {
  const detail = useQuery({
    queryKey: specificationKeys.detail(projectId, id),
    queryFn: () => readSpecification(projectId, id),
    retry: false,
  });

  if (!detail.data) return <SpecificationPage projectId={projectId} id={id} />;

  return (
    <SpecificationsPage
      projectId={projectId}
      detail={{ id, kind: detail.data.kind }}
    />
  );
}
