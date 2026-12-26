"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import type { ScreenTransition } from "@/lib/api/generated/model";
import { specificationCode, specificationHref } from "../../lib/specification";
import { designKey, readSharedLayoutUses } from "../../lib/workspace";

export function SharedLayoutUses({
  projectId,
  layoutId,
  transitions,
  onNavigate,
}: {
  projectId: number;
  layoutId: number;
  transitions: ScreenTransition[];
  onNavigate: (event: { preventDefault: () => void }) => void;
}) {
  const [page, setPage] = useState(1);
  const titleId = useId();
  const uses = useQuery({
    queryKey: [...designKey(projectId), "shared-layout-uses", layoutId, page],
    queryFn: ({ signal }) =>
      readSharedLayoutUses(projectId, layoutId, { page }, { signal }),
  });
  return (
    <div className="grid gap-4 rounded-md border p-3 text-sm sm:grid-cols-2">
      <section className="min-w-0 space-y-2">
        <h2 className="font-medium">共通操作</h2>
        {transitions.length ? (
          <ul className="divide-y border-y">
            {transitions.map((transition) => (
              <li
                key={transition.id}
                className="flex flex-wrap justify-between gap-x-2 py-1.5"
              >
                <span>{transition.name || "操作名未定"}</span>
                <Link
                  className="text-primary underline"
                  href={specificationHref(projectId, transition.target_id)}
                  onClick={onNavigate}
                >
                  {specificationCode({
                    kind: "screen",
                    id: transition.target_id,
                  })}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">共通遷移は未登録です。</p>
        )}
      </section>
      <section className="min-w-0 space-y-2">
        <h2 id={titleId} className="font-medium">
          適用画面{uses.data && ` · ${uses.data.total}件`}
        </h2>
        {uses.isPending && <p role="status">読み込み中…</p>}
        {uses.isError && (
          <DataLoadError
            error={uses.error}
            resourceName="共通レイアウトの適用画面"
            isRetrying={uses.isFetching}
            onRetry={() => void uses.refetch()}
          />
        )}
        {uses.data?.total === 0 && (
          <p className="text-muted-foreground">
            適用している画面はありません。
          </p>
        )}
        {!!uses.data?.items.length && (
          <div
            className="max-h-64 overflow-auto"
            role="region"
            aria-labelledby={titleId}
            tabIndex={0}
          >
            <table className="w-full border-separate border-spacing-0 text-left">
              <thead className="sticky top-0 bg-muted">
                <tr>
                  <th scope="col" className="px-2 py-1.5 font-medium">
                    画面
                  </th>
                  <th scope="col" className="w-20 px-2 py-1.5 font-medium">
                    参照版
                  </th>
                </tr>
              </thead>
              <tbody>
                {uses.data.items.map((screen) => (
                  <tr key={screen.screen_id}>
                    <th
                      scope="row"
                      className="border-b px-2 py-1.5 font-normal"
                    >
                      <Link
                        className="break-words text-primary underline"
                        href={`${specificationHref(projectId, screen.screen_id)}?tab=spec#screen-spec-basic`}
                        onClick={onNavigate}
                      >
                        {screen.screen_title}
                      </Link>
                    </th>
                    <td className="border-b px-2 py-1.5">
                      版{screen.layout_version}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(page > 1 ||
          (uses.data && page * uses.data.page_size < uses.data.total)) && (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              前へ
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={
                !uses.data || page * uses.data.page_size >= uses.data.total
              }
              onClick={() => setPage(page + 1)}
            >
              次へ
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
