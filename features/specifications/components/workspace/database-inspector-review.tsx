"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { readReviewThreadCount, readSpecification } from "../../lib/api";
import {
  specificationKeys,
  type DesignReviewTarget,
} from "../../lib/specification";
import { SpecificationReview } from "../specification-review";
import { detailsTab } from "./design-details";

export function DatabaseInspectorReviewLabel({
  projectId,
  id,
}: {
  projectId: number;
  id: number;
}) {
  const count = useQuery({
    queryKey: [...specificationKeys.detail(projectId, id), "comments", "count"],
    queryFn: ({ signal }) => readReviewThreadCount(projectId, id, signal),
    retry: false,
    staleTime: 30_000,
  });
  return count.data === undefined ? "指摘" : `指摘 (${count.data})`;
}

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
  const [target, setTarget] = useState<DesignReviewTarget | null>(null);
  const [draftDirty, setDraftDirty] = useState(false);
  const trackDirty = useCallback(
    (dirty: boolean) => {
      setDraftDirty(dirty);
      onDirty(dirty);
    },
    [onDirty],
  );
  const detail = useQuery({
    queryKey: specificationKeys.detail(projectId, id),
    queryFn: () => readSpecification(projectId, id),
    retry: false,
  });
  if (detail.isError) {
    return (
      <DataLoadError
        error={detail.error}
        resourceName="テーブルの指摘対象"
        isRetrying={detail.isFetching}
        onRetry={() => void detail.refetch()}
      />
    );
  }
  if (!detail.data) return <p role="status">対象の版を読み込み中…</p>;
  const columns =
    detail.data.content.type === "database"
      ? (detail.data.content.columns ?? [])
      : [];

  function open(path: string, version?: number) {
    if (!allowNavigate()) return;
    const url = new URL(detailHref, window.location.origin);
    url.searchParams.set(
      "tab",
      version ? "history" : detailsTab("database", path),
    );
    url.searchParams.set("focus", path);
    if (version) url.searchParams.set("version", String(version));
    router.push(url.pathname + url.search);
  }
  return (
    <div className="space-y-2">
      {canEdit && (
        <label className="grid gap-1 text-xs">
          指摘対象
          <select
            className="h-8 min-w-0 rounded-md border bg-background px-2"
            value={target?.path ?? ""}
            disabled={draftDirty}
            onChange={(event) => {
              const path = event.target.value;
              setTarget(path ? { path } : null);
            }}
          >
            <option value="">指摘先を選択</option>
            <option value="content">テーブル全体</option>
            {columns
              .filter(({ id }) => id)
              .map((column) => (
                <option
                  key={column.id}
                  value={`content/columns/${column.id}/name`}
                >
                  {column.name || column.physical_name || "名称未設定のカラム"}
                </option>
              ))}
          </select>
        </label>
      )}
      <SpecificationReview
        projectId={projectId}
        row={detail.data}
        canEdit={canEdit}
        target={target}
        onTarget={setTarget}
        onNavigate={(path) => open(path)}
        onHistory={(version, path) => open(path, version)}
        onDirty={trackDirty}
        showTargetHint={false}
      />
    </div>
  );
}
