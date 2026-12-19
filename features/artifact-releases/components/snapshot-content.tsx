"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MarkdownPreview } from "@/components/shared/forms/markdown-textarea";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import type { ArtifactNodeRead } from "@/lib/api/generated/model";
import { FixedDesignDetails } from "@/features/specifications/components/workspace/fixed-design-details";
import type { Content } from "@/features/specifications/lib/specification";
import { readNodes } from "../lib/api";

const SpecificationFields = dynamic(() =>
  import("@/features/specifications/components/specification-fields").then(
    (module) => module.SpecificationFields,
  ),
);
const TestDesignSnapshot = dynamic(() =>
  import("./test-design-snapshot").then((module) => module.TestDesignSnapshot),
);
const labels: Record<string, string> = {
  purpose: "目的",
  project_goal: "案件ゴール",
  project_scope: "対象範囲・対象外",
  project_completion_criteria: "案件の完了条件",
  content: "内容",
  description: "要件の内容",
  rationale: "背景・理由",
  acceptance_criteria: "受け入れ条件",
  summary: "目的・実現すること",
  source: "情報源",
};
const kindLabels: Record<string, string> = {
  requirement_document: "要件定義書",
  section: "セクション",
  requirement: "要件",
  requirement_detail: "種別別の詳細",
  specification: "設計",
};

export function SnapshotNode({ node }: { node: ArtifactNodeRead }) {
  const content = node.payload.content;
  const values =
    node.node_kind === "specification" &&
    content &&
    typeof content === "object" &&
    "type" in content &&
    ["api", "screen", "database"].includes(String(content.type))
      ? {
          title: String(node.payload.title ?? ""),
          summary: String(node.payload.summary ?? ""),
          content: content as Content,
        }
      : null;
  return (
    <article className="min-w-0 border-b pb-5 last:border-b-0">
      <p className="text-xs text-muted-foreground">
        {kindLabels[node.node_kind] ?? node.node_kind}
        {node.source_version ? `・元の版 ${node.source_version}` : ""}
      </p>
      {values ? (
        <div className="mt-2 min-w-0 space-y-4">
          <SpecificationFields
            values={values}
            onChange={() => undefined}
            readOnly
            liveLinks={false}
          />
          {node.source_version !== null && (
            <FixedDesignDetails values={values} version={node.source_version} />
          )}
        </div>
      ) : (
        <>
          {typeof node.payload.title === "string" ? (
            <h3 className="my-2 text-base font-semibold">
              {node.payload.title}
            </h3>
          ) : null}
          <dl className="flex flex-col gap-3">
            {Object.entries(labels).map(([key, label]) =>
              typeof node.payload[key] === "string" && node.payload[key] ? (
                <div key={key}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-sm">
                    <MarkdownPreview
                      liveLinks={false}
                      className="min-h-0"
                      value={String(node.payload[key])}
                    />
                  </dd>
                </div>
              ) : null,
            )}
          </dl>
          {node.node_kind === "requirement_detail" ? (
            <details className="mt-3">
              <summary className="text-sm">詳細項目を確認</summary>
              <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words text-xs">
                {JSON.stringify(node.payload.detail_json, null, 2)}
              </pre>
            </details>
          ) : null}
        </>
      )}
    </article>
  );
}

// フォーカスが本文より先へ進んだ後に、遅れて届いた固定版が展開される場合がある。
function useSnapshotFocus() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const snapshot = root.current;
    if (!snapshot || typeof ResizeObserver === "undefined") return;
    let height = snapshot.getBoundingClientRect().height;
    const observer = new ResizeObserver(() => {
      const rect = snapshot.getBoundingClientRect();
      const growth = rect.height - height;
      height = rect.height;
      const target = document.activeElement;
      if (
        growth <= 0 ||
        !(target instanceof HTMLElement) ||
        !target.matches(":focus-visible") ||
        snapshot.contains(target) ||
        snapshot.closest("main, [role=dialog]") !==
          target.closest("main, [role=dialog]") ||
        !(
          snapshot.compareDocumentPosition(target) &
          Node.DOCUMENT_POSITION_FOLLOWING
        )
      )
        return;
      // 本文が伸びた分を差し引くと画面内にあった要素に限る。フォーカスは動かさない。
      const { top, bottom } = target.getBoundingClientRect();
      if (
        top >= rect.bottom &&
        top >= window.innerHeight &&
        top - growth < window.innerHeight &&
        bottom - growth > 0
      ) {
        target.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    });
    observer.observe(snapshot);
    return () => observer.disconnect();
  }, []);
  return root;
}

export function SnapshotContent({
  projectId,
  releaseId,
  onReady,
}: {
  projectId: number;
  releaseId: string;
  onReady?: (ready: boolean) => void;
}) {
  const query = useInfiniteQuery({
    queryKey: ["artifact-nodes", projectId, releaseId],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      readNodes(projectId, releaseId, {
        page_size: 50,
        cursor: pageParam ?? undefined,
      }),
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    retry: false,
  });
  const nodes = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data],
  );
  const hasGraph = nodes.some((node) => node.node_kind === "test_design");
  const { hasNextPage, isFetching, error, fetchNextPage } = query;
  useEffect(() => {
    if (hasGraph && hasNextPage && !isFetching && !error) void fetchNextPage();
  }, [hasGraph, hasNextPage, isFetching, error, fetchNextPage]);
  const ready = query.isSuccess && !query.hasNextPage && nodes.length > 0;
  useEffect(() => onReady?.(ready), [onReady, ready]);
  const root = useSnapshotFocus();
  return (
    <div ref={root} className="flex min-w-0 flex-col gap-5">
      {query.isPending ? (
        <Skeleton className="h-24" />
      ) : query.error ? (
        <DataLoadError
          error={query.error}
          isRetrying={query.isFetching}
          resourceName="固定した本文"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          {nodes
            .filter((node) => node.node_kind !== "test_design_part")
            .map((node) =>
              node.node_kind === "test_design" ? (
                <TestDesignSnapshot
                  key={node.id}
                  root={node}
                  nodes={nodes}
                  projectId={projectId}
                  complete={!query.hasNextPage}
                />
              ) : (
                <SnapshotNode key={node.id} node={node} />
              ),
            )}
          {query.hasNextPage ? (
            <Button
              variant="outline"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              本文の続きを表示
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}
