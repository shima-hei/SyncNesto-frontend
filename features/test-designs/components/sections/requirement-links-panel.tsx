"use client";

import { useRef, useState } from "react";
import { useListReturnLinks } from "@/hooks/use-list-return-links";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { SearchFilterBar } from "@/components/shared/filters/search-filter-bar";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { Button } from "@/components/ui/button";
import {
  createDesignRequirementLinkProjectsProjectIdTestDesignsDesignIdRequirementLinksPost as createLink,
  deleteDesignRequirementLinkProjectsProjectIdTestDesignsDesignIdRequirementLinksLinkIdDelete as deleteLink,
  listDesignRequirementLinksProjectsProjectIdTestDesignsDesignIdRequirementLinksGet as listLinks,
} from "@/lib/api/generated/test-collaboration/test-collaboration";
import { listRequirementsProjectsProjectIdRequirementsGet as searchRequirements } from "@/lib/api/generated/requirements/requirements";

export function requirementLinksScope(projectId: number, designId: number) {
  return `design-requirements:${projectId}:${designId}`;
}

export function RequirementLinksPanel({
  projectId,
  designId,
  itemId,
  itemCode,
  disabled,
  disabledMessage,
}: {
  projectId: number;
  designId: number;
  itemId: string;
  itemCode: string;
  disabled: boolean;
  disabledMessage?: string;
}) {
  const client = useQueryClient();
  const key = ["design-requirement-links", projectId, designId];
  const [queryText, setQueryText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const links = useQuery({
    queryKey: key,
    queryFn: () => listLinks(projectId, designId),
    retry: false,
  });
  const canSearch = !disabled && links.isSuccess;
  const candidates = useQuery({
    queryKey: ["requirement-link-candidates", projectId, search, page],
    queryFn: () =>
      searchRequirements(projectId, { q: search, page, page_size: 50 }),
    enabled: canSearch && Boolean(search),
    retry: false,
  });
  const related = (links.data ?? []).filter((link) => link.item_id === itemId);
  const root = useRef<HTMLElement>(null);
  const returnLink = useListReturnLinks(
    root,
    requirementLinksScope(projectId, designId),
    !links.isPending && !links.isFetching,
  );
  const existing = new Set(related.map((link) => link.requirement_id));
  const available =
    candidates.data?.items.filter((row) => !existing.has(row.id)) ?? [];
  const locked = disabled || busy || links.isFetching;

  async function mutate(action: () => Promise<unknown>, success: string) {
    if (locked || !links.isSuccess) return;
    setBusy(true);
    try {
      await action();
      toast.success(success);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "更新できませんでした",
      );
    } finally {
      // A lost response can mean the server has already changed the link.
      await Promise.all([
        client.invalidateQueries({ queryKey: key }),
        client.invalidateQueries({
          queryKey: ["requirement-test-coverage", projectId],
        }),
      ]);
      setBusy(false);
    }
  }

  return (
    <section ref={root} className="flex min-w-0 flex-col gap-2">
      <h3 className="font-semibold">{itemCode} の関連要件</h3>
      {disabledMessage && (
        <p className="text-xs text-muted-foreground">{disabledMessage}</p>
      )}
      {links.isError ? (
        <DataLoadError
          resourceName="関連要件"
          error={links.error}
          isRetrying={links.isFetching}
          onRetry={() => void links.refetch()}
        />
      ) : links.isPending ? (
        <p role="status">関連要件を読み込み中…</p>
      ) : related.length ? (
        <ul className="mt-2 space-y-2">
          {related.map((link) => (
            <li
              key={link.id}
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <Link
                {...returnLink(`${itemId}:${link.id}`)}
                className="rounded-sm underline [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-ring"
                href={`/projects/joined/${projectId}/requirements/${link.document_id}/items/${link.requirement_id}`}
              >
                {link.requirement_code} {link.requirement_title}
              </Link>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={locked}
                aria-label={`定義書 #${link.document_id} の ${link.requirement_code} の紐付けを解除`}
                onClick={() =>
                  void mutate(
                    () => deleteLink(projectId, designId, link.id),
                    "紐付けを解除しました",
                  )
                }
              >
                解除
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          関連要件はありません。
        </p>
      )}
      {canSearch && (
        <div className="mt-3 space-y-2">
          <SearchFilterBar
            variant="compact"
            searchInputRef={input}
            searchLabel="紐付ける要件を検索"
            searchPlaceholder="要件コード・名称・内容"
            searchValue={queryText}
            onSearchValueChange={setQueryText}
            onSearch={() => {
              setSearch(queryText.trim());
              setPage(1);
            }}
            applied={{
              query: search,
              clearQuery: () => {
                setQueryText("");
                setSearch("");
                setPage(1);
              },
            }}
          />
          {search &&
            (candidates.isError ? (
              <DataLoadError
                resourceName="要件の候補"
                error={candidates.error}
                isRetrying={candidates.isFetching}
                onRetry={() => void candidates.refetch()}
              />
            ) : candidates.isPending ? (
              <p role="status" className="text-sm text-muted-foreground">
                要件を検索中…
              </p>
            ) : (
              <>
                <p role="status" className="text-sm text-muted-foreground">
                  {candidates.data.total === 0
                    ? "該当する要件はありません。"
                    : !candidates.data.items.length
                      ? "このページには要件がありません。"
                      : !available.length
                        ? "このページの要件はすべて紐付け済みです。"
                        : `検索結果 ${candidates.data.total}件のうち、このページで紐付け可能な要件は${available.length}件です。`}
                </p>
                {available.length > 0 && (
                  <ul
                    key={`${search}:${page}`}
                    aria-label="紐付け可能な要件"
                    className="max-h-64 divide-y overflow-y-auto"
                  >
                    {available.map((row) => (
                      <li
                        key={row.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                      >
                        <div className="min-w-0 flex-[1_1_9rem] wrap-anywhere">
                          <p className="text-xs text-muted-foreground">
                            定義書 #{row.document_id} · {row.requirement_code}
                          </p>
                          {row.title}
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={locked || candidates.isFetching}
                          aria-label={`定義書 #${row.document_id} の ${row.requirement_code} を紐付ける`}
                          onClick={() =>
                            void mutate(
                              () =>
                                createLink(projectId, designId, {
                                  requirement_id: row.id,
                                  item_id: itemId,
                                }),
                              "要件を紐付けました",
                            )
                          }
                        >
                          紐付ける
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                {(page > 1 ||
                  candidates.data.total > candidates.data.page_size) && (
                  <DataPagination
                    page={page}
                    pageSize={candidates.data.page_size}
                    currentCount={candidates.data.items.length}
                    total={candidates.data.total}
                    showCount={false}
                    onPageChange={(next) => {
                      setPage(next);
                      input.current?.focus();
                    }}
                  />
                )}
              </>
            ))}
        </div>
      )}
    </section>
  );
}
