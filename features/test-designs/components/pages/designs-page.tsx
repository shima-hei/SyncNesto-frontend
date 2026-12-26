"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePathname, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SearchFilterBar } from "@/components/shared/filters/search-filter-bar";
import { EntityListTable } from "@/components/shared/grids/entity-list-table";
import { GridToolbar } from "@/components/shared/grids/grid-toolbar";
import { ListOrderControl } from "@/components/shared/grids/list-order-control";
import { TableDetailLink } from "@/components/shared/tables/table-detail-link";
import type { GridColumns } from "@/hooks/use-grid-column-preferences";
import { formatDateTime } from "@/lib/format/date";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import { LoadingState } from "@/components/shared/feedback/loading-state";
import { PageHeader } from "@/components/shared/layout/page-header";
import { Input } from "@/components/ui/input";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useListSearchInput } from "@/hooks/use-list-search-input";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import { useUrlTabState } from "@/hooks/use-url-tab-state";
import {
  orderList,
  parseListOrder,
  type ListOrder,
} from "@/lib/tables/list-order";
import type { TestDesignSummary } from "@/lib/api/generated/model";
import {
  listTestDesignsProjectsProjectIdTestDesignsGet as listDesigns,
  createTestDesignProjectsProjectIdTestDesignsPost as createDesign,
  deleteTestDesignProjectsProjectIdTestDesignsDesignIdDelete as deleteDesign,
} from "@/lib/api/generated/test-designs/test-designs";
import { useDesignPermissions } from "../../hooks/use-design-permissions";
import { useConfirmAction } from "../../hooks/use-confirm-action";
import { caseDesignHref, type DesignSelection } from "../../lib/case-location";
import { CasesSection } from "../sections/cases-section";
import { EntityListPastePreview } from "@/components/shared/grids/entity-list-paste-preview";
import {
  DesignListTitle,
  useDesignTitlePaste,
} from "../sections/design-list-title";
import { TestProgressSection } from "../sections/test-progress-section";

type DesignColumn =
  "id" | "title" | "description" | "version" | "items" | "cases" | "updated";
const designColumns: GridColumns<DesignColumn> = {
  id: { label: "ID", width: 72, required: true },
  title: { label: "設計書名", width: 230, required: true },
  description: { label: "説明", width: 210 },
  version: { label: "版", width: 72 },
  items: { label: "テスト項目", width: 98 },
  cases: { label: "生成ケース", width: 104 },
  updated: { label: "更新日時", width: 160, defaultVisible: false },
};
const CASE_TABS = ["execute", "progress"] as const;
const designOrderFields = [
  {
    key: "title",
    label: "設計書名",
    read: (row: TestDesignSummary) => row.name,
  },
  {
    key: "items",
    label: "テスト項目数",
    read: (row: TestDesignSummary) => row.item_count ?? -1,
  },
  {
    key: "cases",
    label: "テストケース数",
    read: (row: TestDesignSummary) => row.expanded_case_count ?? -1,
  },
];
export function DesignsPage({
  projectId,
  cases = false,
}: {
  projectId: number;
  cases?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [caseTab, setCaseTab] = useUrlTabState({
    values: CASE_TABS,
    defaultValue: "execute",
  });
  const { confirm, confirmDialogProps } = useConfirmAction();
  const permissions = useDesignPermissions(projectId);
  const query = useQuery({
    queryKey: ["test-designs", projectId],
    queryFn: () => listDesigns(projectId),
    retry: false,
  });
  const [name, setName] = useState("");
  const [search, setSearch] = useUrlFilterState(
    cases ? "designQuery" : "q",
    "",
  );
  const [sort, setSort] = useUrlFilterState("designSort", "");
  const [searchInput, setSearchInput] = useListSearchInput(search);
  const [busy, setBusy] = useState(false);
  const [runPending, setRunPending] = useState(false);
  const [workspaceActive, setWorkspaceActive] = useState(false);
  const selectedId = Number(searchParams.get("design"));
  const selected = cases
    ? query.data?.find((d) => d.id === selectedId)
    : undefined;
  const order = cases ? parseListOrder(sort, designOrderFields) : undefined;
  const selection = { query: search.trim(), sort: order ? sort : "" };
  const designHref = (design: TestDesignSummary) =>
    `/projects/joined/${projectId}/test-designs/${design.id}`;
  const queryText = search.trim().toLocaleLowerCase();
  const visibleDesigns =
    !selected && queryText
      ? query.data?.filter((design) =>
          [design.name, design.description].some((value) =>
            value?.toLocaleLowerCase().includes(queryText),
          ),
        )
      : query.data;
  const canRename =
    !cases && permissions.edit && query.isSuccess && !query.isPlaceholderData;
  const paste = useDesignTitlePaste(projectId, visibleDesigns ?? [], canRename);
  async function create() {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const result = await createDesign(projectId, { name: name.trim() });
      await query.refetch();
      router.push(`/projects/joined/${projectId}/test-designs/${result.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "作成できませんでした");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      className={
        workspaceActive
          ? "flex min-w-0 flex-col gap-3"
          : "flex min-w-0 flex-col gap-5"
      }
    >
      <PageHeader
        title={cases ? "テストケース" : "テスト設計書"}
        description={
          cases
            ? workspaceActive
              ? undefined
              : "設計書を選択してケースと実行結果を確認します。"
            : "まず何を確認するかと期待する結果を書きます。条件の組合せが必要になったら、パターンを追加できます。"
        }
      />
      {!cases && permissions.edit && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <FieldGroup className="flex-row flex-wrap items-end">
            <Field className="max-w-md">
              <FieldLabel htmlFor="new-design-name">
                新しいテスト設計書
              </FieldLabel>
              <Input
                id="new-design-name"
                placeholder="設計書名"
                required
                maxLength={200}
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={busy}
              />
            </Field>
            <Button type="submit" disabled={busy || !name.trim()}>
              作成
            </Button>
          </FieldGroup>
        </form>
      )}
      {!selected && !!query.data?.length && (
        <SearchFilterBar
          searchValue={searchInput}
          searchLabel="テスト設計書を検索"
          applied={{
            query: search,
            clearQuery: () => {
              setSearchInput("");
              setSearch("");
            },
          }}
          searchPlaceholder="設計書名、説明"
          searchMaxLength={200}
          variant="compact"
          onSearchValueChange={setSearchInput}
          onSearch={() => setSearch(searchInput.trim().slice(0, 200))}
        />
      )}
      {query.isPending && <LoadingState message="テスト設計書を読み込み中…" />}
      {query.error && (
        <DataLoadError
          error={query.error}
          resourceName="テスト設計書"
          isRetrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      )}
      {!query.isPending && !query.error && !query.data?.length && (
        <EmptyState message="テスト設計書はまだありません。" />
      )}
      {query.isPending || query.error ? null : cases ? (
        selected ? (
          <>
            <div
              hidden={workspaceActive}
              className={
                workspaceActive ? "hidden" : "flex flex-col items-start gap-3"
              }
            >
              <Button
                variant="outline"
                className="w-fit"
                disabled={runPending}
                onClick={() =>
                  router.replace(caseDesignHref(pathname, selection), {
                    scroll: false,
                  })
                }
              >
                ← 設計書を選び直す
              </Button>
              <h2 className="text-xl font-semibold">{selected.name}</h2>
              <Tabs value={caseTab} onValueChange={setCaseTab}>
                <TabsList>
                  <TabsTrigger value="execute">テスト実行</TabsTrigger>
                  <TabsTrigger value="progress" disabled={runPending}>
                    集計・進捗
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              <Link
                className="text-sm underline"
                onNavigate={(event) => {
                  if (runPending) event.preventDefault();
                }}
                href={`/projects/joined/${projectId}/test-designs/${selected.id}?tab=cases`}
              >
                設計書を開く
              </Link>
            </div>
            {caseTab === "progress" ? (
              <TestProgressSection
                projectId={projectId}
                designId={selected.id}
                selection={selection}
              />
            ) : (
              <CasesSection
                onPendingChange={setRunPending}
                onWorkspaceChange={setWorkspaceActive}
                key={selected.id}
                projectId={projectId}
                designId={selected.id}
                version={selected.version}
              />
            )}
          </>
        ) : query.data?.length ? (
          <CaseDesignPicker
            pathname={pathname}
            rows={visibleDesigns ?? []}
            total={query.data.length}
            selection={selection}
            order={order}
            onSort={setSort}
          />
        ) : null
      ) : query.data?.length ? (
        <>
          <EntityListPastePreview
            paste={paste}
            unit="設計書"
            target="テスト設計書名"
          />
          <EntityListTable<TestDesignSummary, DesignColumn>
            onPaste={canRename ? paste.prepare : undefined}
            projectId={projectId}
            preference="test-design-list"
            label="テスト設計書一覧"
            columns={designColumns}
            identifier="id"
            title="title"
            rows={visibleDesigns ?? []}
            localOrder={{
              scope: "all",
              fields: [
                { key: "id", read: (row) => row.id },
                { key: "title", read: (row) => row.name },
                { key: "version", read: (row) => row.version },
                { key: "updated", read: (row) => Date.parse(row.updated_at) },
              ],
            }}
            getHref={designHref}
            clipboardValue={(design, column) => {
              switch (column) {
                case "id":
                  return design.id;
                case "title":
                  return design.name;
                case "description":
                  return design.description;
                case "version":
                  return `v${design.version}`;
                case "items":
                  return design.item_count;
                case "cases":
                  return design.expanded_case_count;
                case "updated":
                  return formatDateTime(design.updated_at);
              }
            }}
            emptyMessage="条件に一致するテスト設計書がありません。"
            rowActions={
              permissions.delete
                ? (design) => (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7"
                      disabled={
                        busy ||
                        paste.pending ||
                        paste.unknown?.row.id === design.id ||
                        !!paste.unknown?.uncertainIds?.includes(design.id)
                      }
                      onClick={() =>
                        confirm({
                          title: `「${design.name}」を削除しますか？`,
                          description:
                            "設計書と全ケースが利用できなくなります。保持期限内はごみ箱から復元できます。",
                          confirmLabel: "削除",
                          destructive: true,
                          onConfirm: async () => {
                            setBusy(true);
                            try {
                              await deleteDesign(projectId, design.id, {
                                version: design.version,
                              });
                              await query.refetch();
                            } finally {
                              setBusy(false);
                            }
                          },
                        })
                      }
                    >
                      削除
                    </Button>
                  )
                : undefined
            }
            renderCell={(design, column, moveByTab) => {
              switch (column) {
                case "id":
                  return (
                    <span className="tabular-nums text-muted-foreground">
                      {design.id}
                    </span>
                  );
                case "title": {
                  const link = (
                    <TableDetailLink
                      href={designHref(design)}
                      label={design.name}
                      className="w-full max-w-none"
                    />
                  );
                  return canRename ? (
                    <DesignListTitle
                      paste={paste}
                      row={design}
                      projectId={projectId}
                      onTab={moveByTab}
                    >
                      {link}
                    </DesignListTitle>
                  ) : (
                    link
                  );
                }
                case "description":
                  return (
                    <span
                      className="block truncate text-muted-foreground"
                      title={design.description}
                    >
                      {design.description || "説明なし"}
                    </span>
                  );
                case "version":
                  return (
                    <span className="tabular-nums">v{design.version}</span>
                  );
                case "items":
                  return (
                    <span className="tabular-nums">
                      {design.item_count ?? "—"}
                    </span>
                  );
                case "cases":
                  return (
                    <span className="tabular-nums">
                      {design.expanded_case_count ?? "—"}
                    </span>
                  );
                case "updated":
                  return (
                    <span className="tabular-nums">
                      {formatDateTime(design.updated_at)}
                    </span>
                  );
              }
            }}
          />
        </>
      ) : null}
      <ConfirmDialog {...confirmDialogProps} />
    </div>
  );
}

function CaseDesignPicker({
  pathname,
  rows,
  total,
  selection,
  order,
  onSort,
}: {
  pathname: string;
  rows: TestDesignSummary[];
  total: number;
  selection: DesignSelection;
  order?: ListOrder;
  onSort: (value: string) => void;
}) {
  return (
    <div className="grid min-w-0 gap-3">
      <GridToolbar label="設計書の表示設定" className="justify-between">
        <span
          role="status"
          className="text-sm tabular-nums text-muted-foreground"
        >
          設計書 {rows.length}件{selection.query && `（全${total}件）`}
        </span>
        <ListOrderControl
          fields={designOrderFields}
          order={order}
          onChange={onSort}
          allowDefault
        />
      </GridToolbar>
      {rows.length ? (
        <ul
          className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"
          aria-label="テストケースの設計書を選択"
        >
          {orderList(rows, designOrderFields, order).map((d) => (
            <li key={d.id} className="min-w-0 [overflow-wrap:anywhere]">
              <Link
                href={caseDesignHref(pathname, selection, d.id)}
                prefetch={false}
                className="block w-full rounded-lg border p-5 text-left transition-colors hover:border-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="block font-semibold">{d.name}</span>
                <span className="mt-2 block text-sm text-muted-foreground">
                  {d.description || "説明なし"}
                </span>
                <span className="mt-2 block text-sm">
                  テスト項目 {d.item_count ?? "—"}件 · テストケース{" "}
                  {d.expanded_case_count ?? "—"}件
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState message="条件に一致するテスト設計書がありません。" />
      )}
    </div>
  );
}
