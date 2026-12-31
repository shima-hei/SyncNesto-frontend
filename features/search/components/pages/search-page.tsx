"use client";

import Link from "next/link";
import { useRef } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/shared/layout/page-header";
import {
  AppliedFilters,
  type AppliedFilter,
} from "@/components/shared/filters/applied-filters";
import { SearchFilterBar } from "@/components/shared/filters/search-filter-bar";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import { TableListSkeleton } from "@/components/shared/tables/table-list-skeleton";
import { Field, FieldLabel } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { listColumns } from "@/components/shared/grids/list-columns";
import type { SearchItem } from "@/lib/api/generated/model";
import { searchResourcesSearchGet as searchResources } from "@/lib/api/generated/search/search";
import { useListSearchInput } from "@/hooks/use-list-search-input";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import { useListReturnFocus } from "@/hooks/use-list-return-focus";
import { useTenant } from "@/features/tenants/providers/tenant-provider";
import {
  SEARCH_MAX_PAGE,
  matchingParts,
  searchCategories,
  searchHref,
  searchKindLabels,
  searchResultHref,
  type SearchCategory,
  type SearchState,
} from "../../lib/search";
import { SearchProjectSelect } from "../shared/search-project-select";

function MatchText({ text, q }: { text: string; q: string }) {
  return matchingParts(text, q).map((part, index) =>
    part.match ? (
      <mark key={index} className="rounded-sm bg-primary/10 text-foreground">
        {part.text}
      </mark>
    ) : (
      <span key={index}>{part.text}</span>
    ),
  );
}

function searchColumns(q: string, remember: (key: string) => void) {
  return listColumns<{ id: string; item: SearchItem }, "result" | "project">(
    "page",
    {
      result: {
        label: "検索結果",
        width: 560,
        required: true,
        sortBy: ({ item }) => item.title,
        text: ({ item }) =>
          [searchKindLabels[item.kind], item.code, item.title, item.excerpt]
            .filter(Boolean)
            .join(" "),
        render: ({ item }) => (
          <div className="flex min-w-0 max-w-[calc(100svw-3.25rem)] flex-col gap-1.5 py-1 whitespace-normal md:max-w-none">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{searchKindLabels[item.kind]}</Badge>
              {item.code ? (
                <span className="break-all text-xs text-muted-foreground">
                  <MatchText text={item.code} q={q} />
                </span>
              ) : null}
            </div>
            <Link
              prefetch={false}
              className="break-words font-medium hover:underline"
              href={searchResultHref(item)}
              data-list-return={`${item.kind}:${item.id}`}
              onNavigate={() => remember(`${item.kind}:${item.id}`)}
            >
              <MatchText text={item.title} q={q} />
            </Link>
            {item.excerpt ? (
              <p className="line-clamp-3 break-words text-sm text-muted-foreground">
                <MatchText text={item.excerpt} q={q} />
              </p>
            ) : null}
            <Link
              prefetch={false}
              className="break-words text-xs text-muted-foreground hover:underline md:hidden"
              data-grid-native-selection=""
              href={`/projects/joined/${item.project_id}`}
            >
              {item.project_name} · {item.project_code}
            </Link>
          </div>
        ),
      },
      project: {
        label: "プロジェクト",
        width: 216,
        text: ({ item }) => [item.project_name, item.project_code].join(" "),
        render: ({ item }) => (
          <div className="whitespace-normal">
            <Link
              data-grid-native-selection=""
              prefetch={false}
              className="break-words hover:underline"
              href={`/projects/joined/${item.project_id}`}
            >
              {item.project_name}
            </Link>
            <p className="break-all text-xs text-muted-foreground">
              {item.project_code}
            </p>
          </div>
        ),
      },
    },
  );
}

export function SearchPage({ state }: { state: SearchState }) {
  const router = useRouter();
  const { tenant } = useTenant();
  const [input, setInput] = useListSearchInput(state.q);
  const [listSort] = useUrlFilterState("listSort", "");
  const searchField = useRef<HTMLInputElement>(null);
  const query = useQuery({
    queryKey: ["resource-search", tenant?.id, state],
    queryFn: ({ signal }) =>
      searchResources(
        {
          q: state.q,
          category: state.category,
          project_id: state.projectId,
          page: state.page,
          page_size: 20,
        },
        { signal },
      ),
    enabled: Boolean(state.q),
    retry: false,
  });
  const navigate = (changes: Partial<SearchState>) =>
    router.push(searchHref({ ...state, page: 1, ...changes }, listSort), {
      scroll: false,
    });
  const filters: AppliedFilter[] = [];
  if (state.q)
    filters.push({
      key: "q",
      label: `検索「${state.q}」`,
      onRemove: () => navigate({ q: "" }),
    });
  const category = searchCategories.find(
    ({ value }) => state.category === value,
  );
  if (category)
    filters.push({
      key: "category",
      label: `種類 ${category.label}`,
      onRemove: () => navigate({ category: undefined }),
    });
  if (state.projectId !== undefined)
    filters.push({
      key: "project",
      label: "プロジェクト",
      onRemove: () => navigate({ projectId: undefined }),
    });
  const items = query.data?.items ?? [];
  const results = useRef<HTMLElement>(null);
  const remember = useListReturnFocus(
    results,
    "resource-search",
    query.isSuccess && !query.isFetching,
  );
  const counts = query.data?.counts;
  const totalBeforeFilter = counts
    ? Object.values(counts).reduce((sum, n) => sum + n, 0)
    : undefined;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader
        title="横断検索"
        description="参加プロジェクトの要件・タスク・ToDo・Q&A・テスト・ドキュメントをまとめて探します。"
      />
      <SearchFilterBar
        searchValue={input}
        searchInputRef={searchField}
        searchLabel="キーワード"
        searchMaxLength={200}
        searchPlaceholder="名前・コード・本文で検索（200文字まで）"
        onSearchValueChange={setInput}
        onSearch={() => navigate({ q: input.trim().slice(0, 200) })}
      >
        <Field>
          <FieldLabel htmlFor="search-category">種類</FieldLabel>
          <Select
            value={state.category ?? "all"}
            onValueChange={(value) =>
              navigate({
                category:
                  value === "all" ? undefined : (value as SearchCategory),
              })
            }
          >
            <SelectTrigger id="search-category" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">
                  すべて
                  {totalBeforeFilter !== undefined
                    ? `（${totalBeforeFilter}）`
                    : ""}
                </SelectItem>
                {searchCategories.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                    {counts ? `（${counts[value]}）` : ""}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="search-project">プロジェクト</FieldLabel>
          <SearchProjectSelect
            value={state.projectId}
            onChange={(projectId) => navigate({ projectId })}
          />
        </Field>
      </SearchFilterBar>
      <AppliedFilters
        filters={filters}
        hasUnappliedSearch={input.trim() !== state.q}
        returnFocus={() => searchField.current?.focus({ preventScroll: true })}
        onReset={() => {
          setInput("");
          navigate({ q: "", category: undefined, projectId: undefined });
        }}
      />
      <p className="text-xs text-muted-foreground">
        閲覧できる最新のデータを検索します。削除済みデータ・履歴・コメント・添付ファイルの中身は対象外です。
      </p>
      {!state.q ? (
        <EmptyState message="キーワードを入力して検索してください。日本語の本文や業務コードでも探せます。" />
      ) : query.isError ? (
        <DataLoadError
          error={query.error}
          resourceName="検索結果"
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      ) : (
        <section
          ref={results}
          aria-label="検索結果"
          aria-busy={query.isFetching}
          className="flex min-w-0 flex-col gap-3"
        >
          <p role="status" aria-live="polite" className="text-sm">
            {query.isPending
              ? "検索中…"
              : `「${state.q}」の検索結果：${query.data?.total ?? 0}件`}
          </p>
          {query.isPending ? (
            <TableListSkeleton message="" widths={["w-48", "w-28"]} />
          ) : (
            <EntityListTable
              projectId="organization"
              preference="resource-search"
              label="検索結果"
              rows={items.map((item) => ({
                id: `${item.kind}:${item.id}`,
                item,
              }))}
              {...searchColumns(state.q, remember)}
              identifier="result"
              title="result"
              pinnable="project"
              getHref={({ item }) => searchResultHref(item)}
              onNavigate={(row) => remember(row.id)}
              linkOnly
              emptyMessage="条件に一致するデータがありません。キーワードや絞り込み条件を変更してください。"
            />
          )}
          <DataPagination
            page={state.page}
            maxPage={SEARCH_MAX_PAGE}
            pageSize={20}
            total={query.data?.total ?? 0}
            currentCount={items.length}
            isFetching={query.isFetching}
            isLoading={query.isPending}
            onPageChange={(page) => navigate({ page })}
          />
          {state.page >= SEARCH_MAX_PAGE ? (
            <p className="text-xs text-muted-foreground">
              表示上限に達しました。キーワード・種類・プロジェクトで条件を絞ってください。
            </p>
          ) : null}
          {state.category || state.projectId ? (
            <Button
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={() =>
                navigate({ category: undefined, projectId: undefined })
              }
            >
              絞り込みを解除
            </Button>
          ) : null}
        </section>
      )}
    </div>
  );
}
