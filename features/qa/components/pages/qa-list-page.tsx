"use client";

import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { PanelRightOpenIcon, PlusIcon } from "lucide-react";
import { useRef, useState } from "react";

import {
  InspectorFormRegistration,
  useInspectorFormGuard,
} from "@/components/shared/detail/inspector-form-guard";
import { ResponsiveInspector } from "@/components/shared/detail/responsive-inspector";
import { StatusIndicator } from "@/components/shared/display/status-badge";
import { UserDisplay } from "@/components/shared/display/user-avatar";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { SearchFilterBar } from "@/components/shared/filters/search-filter-bar";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { PageHeader } from "@/components/shared/layout/page-header";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { TableDetailLink } from "@/components/shared/tables/table-detail-link";
import { TableListSkeleton } from "@/components/shared/tables/table-list-skeleton";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  canCreateQa,
  canLinkQaRequirement,
  canManageQa,
} from "@/features/auth/utils/authorization";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useCurrentProjectRole } from "@/features/projects/hooks/use-current-project-role";
import type { GridColumns } from "@/hooks/use-grid-column-preferences";
import { useListNavigation } from "@/hooks/use-list-navigation";
import { useListSearchInput } from "@/hooks/use-list-search-input";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import {
  listQaItemsProjectsProjectIdQaItemsGet as listQaItems,
  summarizeQaItemsProjectsProjectIdQaItemsSummaryGet as summarizeQaItems,
} from "@/lib/api/generated/qa/qa";
import type {
  ListQaItemsProjectsProjectIdQaItemsGetSort,
  QaItemRead,
} from "@/lib/api/generated/model";
import { formatDateTime } from "@/lib/format/date";
import { parseListOrder } from "@/lib/tables/list-order";
import { cn } from "@/lib/utils";

import { useQaCategories } from "../../hooks/use-qa-options";
import {
  parseQaStatuses,
  QA_PAGE_SIZE,
  QA_SCOPES,
  QA_STATUS_LABELS,
  QA_STATUS_TONES,
  QA_VISIBILITY_LABELS,
  qaDetailHref,
  qaListHref,
  type QaScope,
  qaStatusFilterLabel,
} from "../../lib/qa";
import { qaKeys, refreshQa } from "../../lib/qa-keys";
import { QaCreateForm } from "../forms/qa-create-form";
import { QaQuickAddRow } from "../forms/qa-quick-add-row";
import { QaCategoryDialog } from "../sections/qa-category-dialog";
import { QaDueDate } from "../sections/qa-due-date";
import { QaExportMenu } from "../sections/qa-export-menu";
import { QaImportDialog } from "../sections/qa-import-dialog";
import { QaPreview } from "../sections/qa-preview";

type Column =
  | "code"
  | "title"
  | "status"
  | "answerer"
  | "asker"
  | "due"
  | "category"
  | "updated";

const columns: GridColumns<Column> = {
  code: { label: "ID", width: 80, required: true },
  title: { label: "件名", width: 240, required: true },
  status: { label: "状態", width: 112 },
  answerer: { label: "回答者", width: 132 },
  asker: { label: "質問者", width: 132 },
  due: { label: "回答希望日", width: 160 },
  category: { label: "分類", width: 112 },
  updated: { label: "更新日時", width: 152 },
};

// 並び順はURLの "列_方向"。APIの並び順へ変換する。
const SORTS = [
  { value: "code_desc", label: "ID（新しい順）", api: "-code" },
  { value: "code_asc", label: "ID（古い順）", api: "code" },
  { value: "due_asc", label: "回答希望日（近い順）", api: "due_date" },
  { value: "due_desc", label: "回答希望日（遠い順）", api: "-due_date" },
  { value: "updated_desc", label: "更新日時（新しい順）", api: "-updated_at" },
  { value: "updated_asc", label: "更新日時（古い順）", api: "updated_at" },
] as const satisfies readonly {
  value: string;
  label: string;
  api: ListQaItemsProjectsProjectIdQaItemsGetSort;
}[];
const SORT_FIELDS = [{ key: "code" }, { key: "due" }, { key: "updated" }];

const ALL = "all";

export function QaListPage({ projectId }: { projectId: number }) {
  const [page, setPage] = useUrlFilterState("page", 1);
  const [q, setQ] = useUrlFilterState("q", "");
  const [search, setSearch] = useListSearchInput(q);
  const [scopeParam, setScope] = useUrlFilterState("scope", "all");
  const [statusParam, setStatus] = useUrlFilterState("status", "");
  const [categoryParam, setCategory] = useUrlFilterState("category", ALL);
  const [overdueParam, setOverdue] = useUrlFilterState("overdue", "");
  const [blocksParam, setBlocks] = useUrlFilterState("blocksApproval", "");
  const [documentParam, setDocument] = useUrlFilterState<number | null>(
    "requirementDocument",
    null,
  );
  const [sortParam, setSort] = useUrlFilterState("sort", "code_desc");
  const sort = SORTS.find(({ value }) => value === sortParam) ?? SORTS[0];
  const scope: QaScope = QA_SCOPES.some(({ value }) => value === scopeParam)
    ? (scopeParam as QaScope)
    : "all";
  const statuses = parseQaStatuses(statusParam);
  const categoryId =
    categoryParam === ALL ? undefined : Number(categoryParam) || undefined;
  const overdue = overdueParam === "true" ? true : undefined;

  const { currentProjectRole } = useCurrentProjectRole(projectId);
  const { withReturn } = useListNavigation(qaListHref(projectId));
  const detailHref = (id: number) => withReturn(qaDetailHref(projectId, id));
  const permissions = {
    canEditQuestion: true,
    canManage: canManageQa(currentProjectRole),
    canLinkRequirement: canLinkQaRequirement(currentProjectRole),
  };
  const { categories } = useQaCategories(projectId);
  // CSV取り込みは社内ユーザーだけ（ゲスト種別はAPIでも拒否する）。
  const internalUser = useAuth().user?.user_type === "internal";
  // 承認前の扱いは社内の情報。ゲスト種別ではAPIも条件に使わない。
  const blocksApproval =
    internalUser && blocksParam === "true" ? true : undefined;
  const cache = useQueryClient();

  const filters = {
    q: q || undefined,
    scope,
    category_id: categoryId,
    requirement_document_id: documentParam ?? undefined,
    blocks_approval: blocksApproval,
  };
  // 出力は一覧と同じ条件の全件。ページ送りの条件だけを除く。
  const exportParams = {
    ...filters,
    status: statuses.length ? statuses : undefined,
    overdue,
    sort: sort.api,
  };
  const listParams = { ...exportParams, page, page_size: QA_PAGE_SIZE };
  const query = useQuery({
    queryKey: qaKeys.list(projectId, listParams),
    queryFn: ({ signal }) => listQaItems(projectId, listParams, { signal }),
    placeholderData: keepPreviousData,
  });
  const summary = useQuery({
    queryKey: qaKeys.summary(projectId, filters),
    queryFn: ({ signal }) => summarizeQaItems(projectId, filters, { signal }),
    placeholderData: keepPreviousData,
  });
  const items = query.data?.items ?? [];

  // 右ペインは「登録」か「選択した質問のプレビュー」。起点へフォーカスを戻す。
  const [pane, setPane] = useState<
    { kind: "create" } | { kind: "preview"; id: number } | null
  >(null);
  const trigger = useRef<HTMLElement | null>(null);
  const guard = useInspectorFormGuard();
  const openPane = (next: typeof pane, origin: HTMLElement) => {
    if (!guard.allowLeave()) return;
    trigger.current = origin;
    setPane(next);
  };

  const resetPage = () => setPage(1);
  const counts = summary.data;
  const metric = (
    label: string,
    value: number | undefined,
    active: boolean,
    apply: () => void,
    tone?: "warning",
  ) => (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1">
        <button
          type="button"
          aria-pressed={active}
          onClick={() => {
            apply();
            resetPage();
          }}
          className={cn(
            "rounded-sm text-xl font-semibold tabular-nums underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring",
            active && "underline decoration-2",
            tone === "warning" && value
              ? "text-[var(--status-warning-fg)]"
              : undefined,
          )}
        >
          {value ?? "—"}
        </button>
      </dd>
    </div>
  );
  const setStatusOnly = (value: string) => {
    setStatus(value);
    setOverdue("");
  };

  const applied = [
    ...(statusParam
      ? [
          {
            key: "status",
            label: `状態：${qaStatusFilterLabel(statusParam)}`,
            onRemove: () => (setStatus(""), resetPage()),
          },
        ]
      : []),
    ...(overdue
      ? [
          {
            key: "overdue",
            label: "期限超過",
            onRemove: () => (setOverdue(""), resetPage()),
          },
        ]
      : []),
    ...(blocksApproval
      ? [
          {
            key: "blocksApproval",
            label: "承認前に解決",
            onRemove: () => (setBlocks(""), resetPage()),
          },
        ]
      : []),
    ...(categoryId
      ? [
          {
            key: "category",
            label: `分類：${categories.find((c) => c.id === categoryId)?.name ?? categoryId}`,
            onRemove: () => (setCategory(ALL), resetPage()),
          },
        ]
      : []),
    ...(documentParam
      ? [
          {
            key: "document",
            label: "要件定義書で絞り込み",
            onRemove: () => (setDocument(null), resetPage()),
          },
        ]
      : []),
  ];
  const filtered = Boolean(q || applied.length || scope !== "all");

  return (
    <InspectorFormRegistration value={guard.register}>
      <div className="flex min-w-0 gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <PageHeader
            title="Q&A"
            description="案件の質問と回答を、回答者・期限・状態とあわせて管理します。"
            actions={
              <div className="flex flex-wrap items-start justify-end gap-2">
                {query.isError ? null : (
                  <QaExportMenu
                    path={`/projects/${projectId}/qa-items/export`}
                    params={exportParams}
                    label={String(projectId)}
                  />
                )}
                {permissions.canManage && internalUser ? (
                  <QaCategoryDialog
                    projectId={projectId}
                    onDeleted={(id) => {
                      if (id !== categoryId) return;
                      setCategory(ALL);
                      resetPage();
                    }}
                  />
                ) : null}
                {canCreateQa(currentProjectRole) && internalUser ? (
                  <QaImportDialog projectId={projectId} />
                ) : null}
                {canCreateQa(currentProjectRole) ? (
                  <Button
                    type="button"
                    onClick={(event) =>
                      openPane({ kind: "create" }, event.currentTarget)
                    }
                  >
                    <PlusIcon data-icon="inline-start" />
                    Q&Aを登録
                  </Button>
                ) : null}
              </div>
            }
          />
          {summary.isError ? null : (
            <dl
              aria-label="Q&Aの件数"
              className="grid grid-cols-2 gap-3 border-b pb-4 sm:grid-cols-5"
            >
              {metric(
                "未解決",
                counts
                  ? counts.awaiting_answer + counts.awaiting_confirmation
                  : undefined,
                statusParam === "open" && !overdue,
                () => setStatusOnly("open"),
              )}
              {metric(
                "回答待ち",
                counts?.awaiting_answer,
                statusParam === "awaiting_answer",
                () => setStatusOnly("awaiting_answer"),
              )}
              {metric(
                "確認待ち",
                counts?.awaiting_confirmation,
                statusParam === "awaiting_confirmation",
                () => setStatusOnly("awaiting_confirmation"),
              )}
              {metric(
                "期限超過",
                counts?.overdue,
                Boolean(overdue),
                () => (setStatus(""), setOverdue("true")),
                "warning",
              )}
              {metric(
                "解決済み",
                counts?.resolved,
                statusParam === "resolved",
                () => setStatusOnly("resolved"),
              )}
            </dl>
          )}
          <Tabs
            value={scope}
            onValueChange={(value) => {
              setScope(value);
              resetPage();
            }}
          >
            <TabsList
              aria-label="表示範囲"
              variant="line"
              wrap
              className="justify-start border-b [&>[role=tab]]:flex-none"
            >
              {QA_SCOPES.map(({ value, label }) => (
                <TabsTrigger key={value} value={value}>
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <SearchFilterBar
            searchValue={search}
            searchLabel="Q&Aを検索"
            searchPlaceholder="ID・件名・質問・回答で検索"
            searchMaxLength={200}
            variant="compact"
            applied={{
              query: q,
              clearQuery: () => {
                resetPage();
                setSearch("");
                setQ("");
              },
              filters: applied,
            }}
            onSearchValueChange={setSearch}
            onSearch={() => {
              resetPage();
              setQ(search.trim().slice(0, 200));
            }}
          >
            <Select
              value={statusParam || ALL}
              onValueChange={(value) => {
                setStatusOnly(value === ALL ? "" : value);
                resetPage();
              }}
            >
              <SelectTrigger aria-label="状態で絞り込み" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={ALL}>すべての状態</SelectItem>
                  <SelectItem value="open">未解決</SelectItem>
                  {Object.entries(QA_STATUS_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <Select
              value={categoryId ? String(categoryId) : ALL}
              onValueChange={(value) => {
                setCategory(value);
                resetPage();
              }}
            >
              <SelectTrigger aria-label="分類で絞り込み" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={ALL}>すべての分類</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={String(category.id)}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <Select
              value={sort.value}
              onValueChange={(value) => {
                setSort(value);
                resetPage();
              }}
            >
              <SelectTrigger aria-label="並び順" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {SORTS.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </SearchFilterBar>
          {query.error ? (
            <DataLoadError
              error={query.error}
              resourceName="Q&A"
              isRetrying={query.isFetching}
              onRetry={() => void query.refetch()}
            />
          ) : (
            <>
              {query.isPending ? (
                <TableListSkeleton widths={["w-16", "w-48", "w-20", "w-24"]} />
              ) : (
                <EntityListTable<QaItemRead, Column>
                  projectId={projectId}
                  preference="qa-list"
                  label="Q&A一覧"
                  columns={columns}
                  identifier="code"
                  title="title"
                  rows={items}
                  serverOrder={
                    query.isPlaceholderData
                      ? undefined
                      : parseListOrder(sort.value, SORT_FIELDS)
                  }
                  getHref={(item) => detailHref(item.id)}
                  getRowProps={(item) => ({
                    "aria-selected":
                      pane?.kind === "preview" && pane.id === item.id
                        ? true
                        : undefined,
                  })}
                  clipboardValue={(item, column) => clipboard(item, column)}
                  rowActions={(item) => (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`${item.qa_code}をペインで開く`}
                      title="ペインで開く"
                      onClick={(event) =>
                        openPane(
                          { kind: "preview", id: item.id },
                          event.currentTarget,
                        )
                      }
                    >
                      <PanelRightOpenIcon aria-hidden />
                    </Button>
                  )}
                  actionWidth={56}
                  emptyMessage={
                    filtered
                      ? "条件に一致するQ&Aがありません。"
                      : "Q&Aはまだありません。"
                  }
                  renderCell={(item, column) =>
                    renderCell(detailHref, item, column)
                  }
                />
              )}
              {canCreateQa(currentProjectRole) && !query.isPending ? (
                <QaQuickAddRow
                  projectId={projectId}
                  visibilityLabel={
                    QA_VISIBILITY_LABELS[internalUser ? "internal" : "customer"]
                  }
                  visibleIds={items.map(({ id }) => id)}
                  detailHref={detailHref}
                  onCreated={() => refreshQa(cache, projectId)}
                />
              ) : null}
              <DataPagination
                page={page}
                pageSize={QA_PAGE_SIZE}
                total={query.data?.total ?? 0}
                currentCount={items.length}
                isFetching={query.isFetching}
                isLoading={query.isPending}
                onPageChange={setPage}
              />
            </>
          )}
        </div>
        <ResponsiveInspector
          projectId={projectId}
          preference="qa-pane"
          title={pane?.kind === "create" ? "Q&Aを登録" : "Q&Aの詳細"}
          open={pane !== null}
          trigger={trigger}
          onOpenChange={(open) => {
            if (open) return;
            if (!guard.allowLeave()) return false;
            setPane(null);
          }}
        >
          {pane?.kind === "create" ? (
            <QaCreateForm
              projectId={projectId}
              permissions={permissions}
              onCreated={() => refreshQa(cache, projectId)}
            />
          ) : pane?.kind === "preview" ? (
            <QaPreview key={pane.id} projectId={projectId} qaId={pane.id} />
          ) : null}
        </ResponsiveInspector>
      </div>
    </InspectorFormRegistration>
  );
}

function renderCell(
  detailHref: (id: number) => string,
  item: QaItemRead,
  column: Column,
) {
  switch (column) {
    case "code":
      return (
        <span className="tabular-nums text-muted-foreground">
          {item.qa_code}
        </span>
      );
    case "title":
      return (
        <TableDetailLink
          href={detailHref(item.id)}
          label={item.title}
          className="w-full max-w-none"
        />
      );
    case "status":
      return (
        <StatusIndicator tone={QA_STATUS_TONES[item.status]}>
          {QA_STATUS_LABELS[item.status]}
        </StatusIndicator>
      );
    case "answerer":
      return <UserDisplay name={item.answerer?.name} truncate />;
    case "asker":
      return (
        <UserDisplay name={item.asker?.name} emptyLabel="質問者不明" truncate />
      );
    case "due":
      return <QaDueDate item={item} compact />;
    case "category":
      return <span className="truncate">{item.category?.name ?? "—"}</span>;
    case "updated":
      return (
        <span className="tabular-nums">{formatDateTime(item.updated_at)}</span>
      );
  }
}

function clipboard(item: QaItemRead, column: Column) {
  switch (column) {
    case "code":
      return item.qa_code;
    case "title":
      return item.title;
    case "status":
      return QA_STATUS_LABELS[item.status];
    case "answerer":
      return item.answerer?.name ?? "";
    case "asker":
      return item.asker?.name ?? "";
    case "due":
      return item.due_date ?? "";
    case "category":
      return item.category?.name ?? "";
    case "updated":
      return formatDateTime(item.updated_at);
  }
}
