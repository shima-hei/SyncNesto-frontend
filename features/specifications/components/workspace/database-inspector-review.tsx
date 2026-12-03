"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { readSpecification } from "../../lib/api";
import {
  specificationKeys,
  type DesignReviewTarget,
} from "../../lib/specification";
import { SpecificationReview } from "../specification-review";

export function DatabaseInspectorReview({
  projectId,
  id,
  detailHref,
  canEdit,
  onDirty,
  allowNavigate,
}: {
  projectId: number;
  id: number;
  detailHref: string;
  canEdit: boolean;
  onDirty: (dirty: boolean) => void;
  allowNavigate: () => boolean;
}) {
  const router = useRouter();
  const [target, setTarget] = useState<DesignReviewTarget | null>({
    path: "content",
  });
  const detail = useQuery({
    queryKey: specificationKeys.detail(projectId, id),
    queryFn: () => readSpecification(projectId, id),
    retry: false,
  });
  if (detail.isError) {
    return (
      <DataLoadError
        resourceName="テーブルの指摘対象"
        isRetrying={detail.isFetching}
        onRetry={() => void detail.refetch()}
      />
    );
  }
  if (!detail.data) return <p role="status">対象の版を読み込み中…</p>;

  function open(path: string, version?: number) {
    if (!allowNavigate()) return;
    const url = new URL(detailHref, window.location.origin);
    url.searchParams.set("tab", version ? "history" : "content");
    url.searchParams.set("focus", path);
    if (version) url.searchParams.set("version", String(version));
    router.push(url.pathname + url.search);
  }
  return (
    <SpecificationReview
      projectId={projectId}
      row={detail.data}
      canEdit={canEdit}
      target={target}
      onTarget={setTarget}
      onNavigate={(path) => open(path)}
      onHistory={(version, path) => open(path, version)}
      onDirty={onDirty}
    />
  );
}
