"use client";

import { useCallback, useRef, useState, type MouseEventHandler } from "react";
import { useQuery } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import { usePageCorrection } from "@/hooks/use-page-correction";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { specificationCode } from "../../lib/specification";
import { designKey, readDesignDiagram } from "../../lib/workspace";
import { SpecificationPage } from "../specification-page";

const pageSize = 50;

export function ScreenLayoutsView({
  projectId,
  canCreate,
  onCreate,
  onGuard,
  createdId,
}: {
  projectId: number;
  canCreate: boolean;
  onCreate: MouseEventHandler<HTMLButtonElement>;
  onGuard: (guard: (() => boolean) | null) => void;
  createdId?: number;
}) {
  const [page, setPage] = useUrlFilterState("layoutPage", 1);
  const [selected, setSelected] = useState<{
    id?: number;
    afterCreation?: number;
  }>();
  const departureGuard = useRef<(() => boolean) | null>(null);
  const registerGuard = useCallback(
    (guard: (() => boolean) | null) => {
      departureGuard.current = guard;
      onGuard(guard);
    },
    [onGuard],
  );
  const allowDeparture = () => departureGuard.current?.() !== false;
  const create: MouseEventHandler<HTMLButtonElement> = (event) => {
    if (allowDeparture()) onCreate(event);
  };
  const layouts = useQuery({
    queryKey: [...designKey(projectId), "shared-layouts", page],
    queryFn: ({ signal }) =>
      readDesignDiagram(
        projectId,
        { kind: "screen", screen_kind: "layout", page, page_size: pageSize },
        { signal },
      ),
  });

  const correcting = usePageCorrection(page, setPage, pageSize, {
    total: layouts.data?.total,
    isFetching: layouts.isFetching,
    error: layouts.error,
  });
  if (layouts.isError)
    return (
      <DataLoadError
        error={layouts.error}
        isRetrying={layouts.isFetching}
        resourceName="共通レイアウト"
        onRetry={() => void layouts.refetch()}
      />
    );
  if (layouts.isPending || correcting)
    return (
      <p className="p-4 text-sm" role="status">
        共通レイアウトを読み込み中…
      </p>
    );
  if (!layouts.data.total)
    return (
      <Empty className="min-h-0 overflow-auto">
        <div
          aria-hidden="true"
          className="grid w-48 grid-cols-[3rem_1fr] gap-1 rounded-md border bg-muted/40 p-1 text-[10px]"
        >
          <div className="col-span-2 rounded bg-primary/15 p-1">
            共通ヘッダー
          </div>
          <div className="grid min-h-16 place-items-center rounded bg-primary/10">
            共通メニュー
          </div>
          <div className="grid place-items-center rounded border border-dashed text-muted-foreground">
            画面固有の領域
          </div>
        </div>
        <EmptyHeader>
          <EmptyTitle>共通レイアウトが登録されていません</EmptyTitle>
          <EmptyDescription>
            ヘッダーやサイドメニューなど、複数の画面で共通する構成を定義できます。
          </EmptyDescription>
        </EmptyHeader>
        {canCreate && (
          <Button size="sm" onClick={create}>
            <PlusIcon /> 最初のレイアウトを作成
          </Button>
        )}
      </Empty>
    );

  const id =
    (selected?.afterCreation === createdId ? selected?.id : createdId) ??
    layouts.data.nodes[0]?.id;
  return (
    <div className="min-h-0 min-w-0 flex-1 space-y-3 overflow-auto p-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-0 items-center gap-2 text-sm">
          <span className="shrink-0">レイアウト</span>
          <select
            aria-label="編集する共通レイアウト"
            className="h-8 max-w-64 min-w-0 rounded border bg-background px-2"
            value={id}
            onChange={(event) => {
              if (!allowDeparture()) return;
              setSelected({
                id: Number(event.target.value),
                afterCreation: createdId,
              });
            }}
          >
            {id && !layouts.data.nodes.some((node) => node.id === id) && (
              <option value={id}>
                {specificationCode({ id, kind: "screen" })}
              </option>
            )}
            {layouts.data.nodes.map((node) => (
              <option key={node.id} value={node.id}>
                {node.title}
              </option>
            ))}
          </select>
        </label>
        {canCreate && (
          <Button size="sm" className="ml-auto" onClick={create}>
            <PlusIcon /> 共通レイアウトを追加
          </Button>
        )}
      </div>
      {layouts.data.total > pageSize && (
        <DataPagination
          page={page}
          total={layouts.data.total}
          pageSize={pageSize}
          currentCount={layouts.data.nodes.length}
          onPageChange={(next) => {
            if (!allowDeparture()) return;
            // Paging dismisses the automatic selection of a newly created layout.
            setSelected({ afterCreation: createdId });
            setPage(next);
          }}
        />
      )}
      {id && (
        <SpecificationPage
          key={id}
          projectId={projectId}
          id={id}
          kind="screen"
          inline
          onGuard={registerGuard}
        />
      )}
    </div>
  );
}
