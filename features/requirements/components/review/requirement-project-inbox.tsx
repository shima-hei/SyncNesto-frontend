"use client";

import Link from "next/link";
import { useRef } from "react";
import { useListReturnFocus } from "@/hooks/use-list-return-focus";
import { useQuery } from "@tanstack/react-query";
import { FileCheckIcon, MessageSquareIcon } from "lucide-react";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SearchFilterBar } from "@/components/shared/filters/search-filter-bar";
import { GridFilterChip } from "@/components/shared/grids/grid-filter-panel";
import { GridFilterPopover } from "@/components/shared/grids/grid-filter-popover";
import { GridToolbar } from "@/components/shared/grids/grid-toolbar";
import { useListSearchInput } from "@/hooks/use-list-search-input";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import {
  reviewRequestStatus,
  reviewTargetKind,
} from "@/features/requirements/lib/requirement-workflow-review";
import type { RequirementWorkflowRead } from "@/lib/api/generated/model";
import { listRequirementWorkflowProjectsProjectIdRequirementWorkflowGet as listWorkflow } from "@/lib/api/generated/requirement-workflow/requirement-workflow";
import { formatDate } from "@/lib/format/date";

const views = [
  { value: "assigned", label: "自分への依頼" },
  { value: "requested", label: "自分の申請" },
  { value: "all", label: "すべて" },
] as const;

const kinds = {
  review: "レビュー",
  formal_approval: "正式承認",
} satisfies Record<RequirementWorkflowRead["kind"], string>;

const inboxStatuses = {
  ...reviewRequestStatus,
  requested: "対応待ち・進行中",
} satisfies Record<RequirementWorkflowRead["status"], string>;

export function RequirementProjectInbox({
  projectId,
  documentId,
}: {
  projectId: number;
  documentId?: number;
}) {
  const [rawView, setView] = useUrlFilterState("workflowView", "all");
  const [page, setPage] = useUrlFilterState("workflowPage", 1);
  const [rawKind, setKind] = useUrlFilterState("workflowKind", "");
  const [rawStatus, setStatus] = useUrlFilterState("workflowStatus", "");
  const [search, setSearch] = useUrlFilterState("workflowQ", "");
  const [searchDraft, setSearchDraft] = useListSearchInput(search);
  const view = views.find((item) => item.value === rawView)?.value ?? "all";
  const kind = Object.hasOwn(kinds, rawKind)
    ? (rawKind as RequirementWorkflowRead["kind"])
    : undefined;
  const status = Object.hasOwn(inboxStatuses, rawStatus)
    ? (rawStatus as RequirementWorkflowRead["status"])
    : undefined;
  const selectedFilters = [
    { label: "種類", value: kind, choices: kinds, choose: setKind },
    { label: "状態", value: status, choices: inboxStatuses, choose: setStatus },
  ];
  const activeFilters = selectedFilters.filter(({ value }) => value);
  const resetAndChoose = (setter: (value: string) => void, value: string) => {
    setter(value);
    setPage(1);
  };
  const query = useQuery({
    queryKey: [
      "requirement-workflow",
      projectId,
      documentId,
      "inbox",
      view,
      page,
      kind,
      status,
      search,
    ],
    queryFn: ({ signal }) =>
      listWorkflow(
        projectId,
        {
          document_id: documentId,
          view,
          page,
          page_size: 20,
          kind,
          status,
          q: search.slice(0, 100) || undefined,
        },
        { signal },
      ),
    retry: false,
  });

  const rows = query.data?.items ?? [];
  const inbox = useRef<HTMLElement>(null);
  const remember = useListReturnFocus(
    inbox,
    "workflow-inbox",
    query.isSuccess && !query.isFetching,
  );
  return (
    <section
      ref={inbox}
      aria-label="要件定義書のレビュー・正式承認"
      className="grid min-w-0 gap-4"
    >
      <div
        className="flex flex-wrap gap-2 border-b pb-3"
        role="group"
        aria-label="表示する依頼"
      >
        {views.map((item) => (
          <Button
            key={item.value}
            type="button"
            size="sm"
            variant={view === item.value ? "secondary" : "ghost"}
            aria-pressed={view === item.value}
            onClick={() => {
              setView(item.value);
              setPage(1);
            }}
          >
            {item.label}
            {view === item.value && query.data ? ` ${query.data.total}` : ""}
          </Button>
        ))}
      </div>
      <SearchFilterBar
        searchValue={searchDraft}
        searchLabel="対象名・版番号"
        searchPlaceholder="要件定義、R-001"
        searchMaxLength={100}
        variant="compact"
        onSearchValueChange={setSearchDraft}
        onSearch={() =>
          resetAndChoose(setSearch, searchDraft.trim().slice(0, 100))
        }
      >
        <GridToolbar
          label="レビュー・正式承認の絞り込み"
          className="col-span-full"
        >
          <GridFilterPopover
            count={activeFilters.length}
            conditions={selectedFilters.map(
              ({ label, value, choices, choose }) => ({
                label,
                controls: (close) => (
                  <label className="grid gap-1 text-sm">
                    {label}
                    <select
                      value={value ?? ""}
                      className="h-8 rounded-md border bg-background px-2"
                      onChange={(event) => {
                        resetAndChoose(choose, event.currentTarget.value);
                        close();
                      }}
                    >
                      <option value="">すべて</option>
                      {Object.entries(choices).map(([key, name]) => (
                        <option key={key} value={key}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                ),
              }),
            )}
          />
          {activeFilters.map(({ label, value, choices, choose }) => (
            <GridFilterChip
              key={label}
              label={`${label} · ${(choices as Record<string, string>)[value ?? ""]}`}
              onClear={() => resetAndChoose(choose, "")}
            />
          ))}
          {activeFilters.length > 1 && (
            <Button
              variant="ghost"
              size="sm"
              type="button"
              onClick={() => {
                setKind("");
                setStatus("");
                setPage(1);
              }}
            >
              フィルタをすべて解除
            </Button>
          )}
        </GridToolbar>
      </SearchFilterBar>
      {query.error ? (
        <DataLoadError
          error={query.error}
          isRetrying={query.isFetching}
          resourceName="レビュー・承認一覧"
          onRetry={() => void query.refetch()}
        />
      ) : query.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          依頼を読み込んでいます…
        </p>
      ) : rows.length ? (
        <ul className="divide-y border-y">
          {rows.map((row) => {
            const formal = row.kind === "formal_approval";
            const Icon = formal ? FileCheckIcon : MessageSquareIcon;
            return (
              <li key={row.id}>
                <Link
                  href={`/projects/joined/${projectId}/requirement-workflow/${row.id}`}
                  data-list-return={row.id}
                  onNavigate={() => remember(row.id)}
                  className="flex min-w-0 items-start gap-3 rounded-md px-2 py-4 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Icon
                    className="mt-0.5 size-5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <div className="grid min-w-0 flex-1 gap-1">
                    <span className="font-medium [overflow-wrap:anywhere]">
                      {row.target_title}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {reviewTargetKind[row.scope_kind]} ・ {row.version_label}{" "}
                      ・ {formal ? "正式承認" : "レビュー依頼"}
                    </span>
                    {row.due_on ? (
                      <span className="text-xs text-muted-foreground">
                        回答期限{" "}
                        <time dateTime={row.due_on}>
                          {formatDate(row.due_on)}
                        </time>
                      </span>
                    ) : null}
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      row.status === "requested" ||
                      row.status === "changes_requested"
                        ? "border-[var(--status-warning-border)] text-[var(--status-warning-fg)]"
                        : undefined
                    }
                  >
                    {formal && row.status === "requested"
                      ? "承認待ち"
                      : reviewRequestStatus[row.status]}
                  </Badge>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          この条件に該当する依頼はありません。
        </p>
      )}
      {query.data && query.data.total > query.data.page_size ? (
        <DataPagination
          page={page}
          pageSize={query.data.page_size}
          total={query.data.total}
          currentCount={rows.length}
          isFetching={query.isFetching}
          onPageChange={setPage}
        />
      ) : null}
    </section>
  );
}
