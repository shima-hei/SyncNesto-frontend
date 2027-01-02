"use client";

import { caseWindow } from "@/features/test-designs/lib/grid-window";
import { UserDisplay } from "@/components/shared/display/user-avatar";
import { statusToneClasses } from "@/components/shared/display/status-badge";
import { CaseStatusBadge } from "../shared/case-status-badge";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import Link from "next/link";
import { sameTabLink } from "@/components/shared/navigation/same-tab-link";
import { draftTraversal } from "@/components/shared/navigation/draft-traversal";
import { useListSearchInput } from "@/hooks/use-list-search-input";
import { usePathname, useSearchParams } from "next/navigation";
import {
  type CaseFilters,
  caseListHref,
  positiveCaseParameter,
  runCaseIds,
  resolveSavedCase,
  type SavedCase,
} from "../../lib/case-location";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { TriangleAlertIcon } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/error";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/dialogs/confirm-dialog";
import { ChangeLogDiffRows } from "@/components/shared/change-log/change-log-card";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import {
  AppliedFilters,
  type AppliedFilter,
} from "@/components/shared/filters/applied-filters";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { GridToolbar } from "@/components/shared/grids/grid-toolbar";
import { ListOrderControl } from "@/components/shared/grids/list-order-control";
import {
  orderList,
  parseListOrder,
  type ListOrder,
} from "@/lib/tables/list-order";
import { TableCopyButton } from "@/components/shared/tables/table-copy-button";
import { mutationFailure } from "@/components/shared/forms/mutation-feedback";
import {
  GridDensityButton,
  useGridDensity,
} from "@/components/shared/grids/grid-density";
import { GridContextMenuItem } from "@/components/shared/grids/grid-context-menu";
import { GridCellContextMenu } from "@/components/shared/grids/grid-cell-context-menu";
import { GridChangeComparison } from "@/components/shared/grids/grid-change-comparison";
import { GridColumnContextMenu } from "@/components/shared/grids/grid-column-context-menu";
import { GridColumnResizeHandle } from "@/components/shared/grids/grid-column-resize-handle";
import { OrderedGridColumnSettings } from "@/components/shared/grids/ordered-grid-column-settings";
import { useTableGrid } from "@/components/shared/grids/use-table-grid";
import { useGridColumnDrag } from "@/components/shared/grids/use-grid-column-drag";
import { useOrderedGridColumns } from "@/hooks/use-ordered-grid-columns";
import { clampGridColumnWidth } from "@/lib/tables/grid-column-width";
import { cn } from "@/lib/utils";
import { SaveResultCheck } from "@/components/shared/forms/save-result-check";
import { SaveStatus } from "@/components/shared/forms/save-status";
import { Input } from "@/components/ui/input";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { TestCaseRead, TestCaseUpdate } from "@/lib/api/generated/model";
import {
  listTestCasesProjectsProjectIdTestDesignsDesignIdCasesGet as listCases,
  updateTestCaseProjectsProjectIdTestDesignsDesignIdCasesCaseIdPatch as updateCase,
  refreshTestCaseProjectsProjectIdTestDesignsDesignIdCasesCaseIdRefreshPost as refreshCase,
  readTestDesignProjectsProjectIdTestDesignsDesignIdGet as readDesign,
} from "@/lib/api/generated/test-designs/test-designs";
import { listDesignIssuesProjectsProjectIdTestDesignsDesignIdIssuesGet as listDesignIssues } from "@/lib/api/generated/test-issues/test-issues";
import { useDesignPermissions } from "../../hooks/use-design-permissions";
import { useConfirmAction } from "../../hooks/use-confirm-action";
import { CaseExecutionHistory } from "./case-execution-history";
import { itemColumns } from "../../lib/design";
import { caseStatusByKey, caseStatusItems } from "../../lib/case-status";
import {
  compareCaseResults,
  isNewerCase,
  type CaseAttempt,
  type CaseConflict,
} from "../../lib/case-conflict";
import {
  getCaseDesignDiff,
  getCaseDesignSummary,
  type CaseSource,
} from "../../lib/case-diff";

const sourceOf = (c: TestCaseRead) => c.source as unknown as CaseSource;
const casePageSize = 50;
const itemLabels = Object.fromEntries(itemColumns);
const caseColumns = {
  code: { label: "項目番号", width: 104, required: true },
  target_feature: { label: itemLabels.target_feature, width: 176 },
  viewpoint: { label: itemLabels.viewpoint, width: 176 },
  content: { label: itemLabels.content, width: 192 },
  preconditions: { label: itemLabels.preconditions, width: 176 },
  steps: { label: itemLabels.steps, width: 176 },
  test_data: { label: itemLabels.test_data, width: 176 },
  pattern: { label: "パターン", width: 176 },
  expected_result: { label: "期待値", width: 176 },
  status: { label: "状態", width: 128, required: true },
  impact: { label: "影響", width: 128 },
  actions: { label: "操作", width: 136, required: true },
};
type CaseListColumn = keyof typeof caseColumns;

function CaseStatusSelect({
  value,
  disabled,
  label,
  onChange,
}: {
  value: TestCaseRead["status"];
  disabled: boolean;
  label: string;
  onChange: (value: TestCaseRead["status"]) => void;
}) {
  return (
    <select
      aria-label={label}
      className={cn(
        "min-w-24 rounded border p-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        statusToneClasses[caseStatusByKey[value].tone],
      )}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as TestCaseRead["status"])}
    >
      {caseStatusItems.map(({ key, label: text }) => (
        <option key={key} value={key} className="bg-background text-foreground">
          {text}
        </option>
      ))}
    </select>
  );
}

function PatternDetails({ source }: { source: CaseSource }) {
  if (!source.pattern) return <>－</>;
  return (
    <div className="min-w-0 whitespace-pre-wrap wrap-anywhere">
      <div className="font-medium">
        {source.pattern_table?.name} {source.pattern.code}
      </div>
      {source.values.map((v, i) => (
        <div key={i}>
          {v.factor}：{v.level ?? "－"}
        </div>
      ))}
    </div>
  );
}

const expectations = (s: CaseSource) =>
  s.expected_values ?? (s.expected_value ? [s.expected_value] : []);

function caseCellValue(row: TestCaseRead, key: CaseListColumn) {
  const source = sourceOf(row);
  switch (key) {
    case "pattern":
      return source.pattern?.code;
    case "expected_result":
      return [
        source.item.expected_result,
        ...expectations(source).map((value) => value.name),
      ]
        .filter(Boolean)
        .join("\n");
    case "status":
      return caseStatusByKey[row.status].label;
    case "impact":
      return row.stale ? "影響あり" : !row.active ? "生成元なし" : "";
    case "actions":
      return "";
    default:
      return source.item[key];
  }
}

const caseOrderFields = (Object.keys(caseColumns) as CaseListColumn[])
  .filter((key) => key !== "actions")
  .map((key) => ({
    key,
    label: caseColumns[key].label,
    read(row: TestCaseRead) {
      if (key === "status")
        return caseStatusItems.findIndex((status) => status.key === row.status);
      if (key === "pattern") {
        const { pattern_table, pattern } = sourceOf(row);
        return pattern ? `${pattern_table?.name ?? ""} ${pattern.code}` : "";
      }
      return caseCellValue(row, key) ?? "";
    },
  }));

function CaseListGrid({
  scope,
  order,
  detailList,
  visibleCases,
  columns,
  standardDensity,
  fixedOffsets,
  fixedWidth,
  renderListCell,
  openDetail,
}: {
  scope: string;
  order?: ListOrder;
  detailList: RefObject<HTMLDivElement | null>;
  visibleCases: TestCaseRead[];
  columns: ReturnType<typeof useOrderedGridColumns<CaseListColumn>>;
  standardDensity: boolean;
  fixedOffsets: Map<CaseListColumn, number>;
  fixedWidth: number;
  openDetail: (row: TestCaseRead) => void;
  renderListCell: (
    c: TestCaseRead,
    key: Exclude<CaseListColumn, "code">,
  ) => ReactNode;
}) {
  const dragColumn = useGridColumnDrag(columns.moveColumn);
  const rows = new Map(visibleCases.map((row) => [row.id, row]));
  const current = JSON.stringify([
    scope,
    visibleCases.map(({ id, version }) => [id, version]),
    columns.visible,
  ]);
  // Even an empty result followed by clearing the filter starts a new range.
  const [view, setView] = useState({ current, revision: 0 });
  if (view.current !== current) {
    setView({ current, revision: view.revision + 1 });
  }
  const grid = useTableGrid<CaseListColumn, string>({
    scope: String(view.revision),
    regionRef: detailList,
    rows: [...rows.keys()],
    columns: columns.visible,
    value: ({ id, column }) => {
      const row = rows.get(id);
      return row && caseCellValue(row, column);
    },
  });
  return (
    <GridCellContextMenu
      className="contents"
      grid={grid}
      columnLabel={(key) => caseColumns[key].label}
      beforeCopy={({ address }) => {
        const row = rows.get(address.id);
        return (
          row && (
            <GridContextMenuItem afterClose onSelect={() => openDetail(row)}>
              詳細を開く
            </GridContextMenuItem>
          )
        );
      }}
    >
      <GridColumnContextMenu
        {...columns}
        viewport={{
          ...grid.viewport,
          style: {
            scrollPaddingInlineStart: fixedWidth,
            scrollPaddingBlockStart: 44,
          },
          tabIndex: 0,
          role: "region",
          "aria-label": "テストケース一覧",
          className:
            "max-h-[65dvh] overflow-auto rounded-md border focus-visible:outline-2 focus-visible:outline-ring [&_[data-grid-selected=true]]:bg-accent [&_[data-grid-selected=true]]:inset-ring [&_[data-grid-selected=true]]:inset-ring-ring [&_[data-grid-column]:focus-visible]:outline-ring [&_[data-grid-column]:focus-visible]:-outline-offset-2 [&_[data-grid-column]:focus-visible]:outline-2",
        }}
      >
        <table
          role="grid"
          aria-label="ケースと実行状態"
          className={cn(
            "table-fixed text-sm",
            standardDensity
              ? "[&_td]:min-h-11 [&_th]:h-11"
              : "[&_tbody_td]:py-1 [&_tbody_th]:py-1",
          )}
          style={{
            width: columns.visible.reduce(
              (width, id) => width + columns.widths[id],
              0,
            ),
          }}
        >
          <colgroup>
            {columns.visible.map((id) => (
              <col key={id} style={{ width: columns.widths[id] }} />
            ))}
          </colgroup>
          <thead className="sticky top-0 z-10">
            <tr className="border-b bg-muted">
              {columns.columns
                .filter((column) => column.visible)
                .map((column) => (
                  <th
                    key={column.id}
                    scope="col"
                    data-grid-column-header={column.id}
                    aria-sort={
                      order?.key === column.id
                        ? order.direction === "asc"
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                    aria-label={column.label}
                    style={{ left: fixedOffsets.get(column.id) }}
                    className={cn(
                      "relative p-2 pe-4 text-left",
                      fixedOffsets.has(column.id) && "sticky z-10 bg-muted",
                    )}
                    {...dragColumn.target(column.id)}
                  >
                    <span
                      className="flex min-w-0 items-center gap-1"
                      {...(column.canMove
                        ? dragColumn.handle(column.id, column.label)
                        : {})}
                    >
                      <span className="truncate">{column.label}</span>
                      {order?.key === column.id && (
                        <span aria-hidden="true">
                          {order.direction === "asc" ? "↑" : "↓"}
                        </span>
                      )}
                    </span>
                    <GridColumnResizeHandle
                      label={column.label}
                      width={columns.widths[column.id]}
                      autoSize
                      clamp={clampGridColumnWidth}
                      onPreview={(width) =>
                        columns.previewWidth(column.id, width)
                      }
                      onResize={(width) => columns.onWidth(column.id, width)}
                    />
                  </th>
                ))}
            </tr>
          </thead>
          <tbody>
            {visibleCases.map((c) => {
              const s = sourceOf(c);
              return (
                <tr
                  key={c.id}
                  className={`border-b align-top ${caseStatusByKey[c.status].rowClassName}`}
                >
                  {columns.visible.map((key) => {
                    const left = fixedOffsets.get(key);
                    const pinned = fixedOffsets.has(key);
                    if (key === "code")
                      return (
                        <th
                          {...grid.cell(c.id, key)}
                          key={key}
                          scope="row"
                          style={{ left }}
                          className={cn(
                            "p-2 text-left font-medium break-words",
                            pinned && "sticky z-[1] bg-background",
                          )}
                        >
                          {s.item.code}
                        </th>
                      );
                    const cell = grid.cell(c.id, key, {
                      editControl: "[data-grid-editor]",
                      activateControl: "a,button:not(:disabled)",
                    });
                    return (
                      <td
                        {...cell}
                        onKeyDown={(event) => {
                          if (
                            key === "status" &&
                            (event.key === "F2" || event.key === "Enter") &&
                            event.target === event.currentTarget &&
                            !event.defaultPrevented &&
                            !event.nativeEvent.isComposing &&
                            event.keyCode !== 229 &&
                            !event.altKey &&
                            !event.metaKey &&
                            !event.ctrlKey
                          ) {
                            const select =
                              event.currentTarget.querySelector<HTMLSelectElement>(
                                "select:enabled",
                              );
                            if (select) {
                              event.preventDefault();
                              select.focus();
                            }
                            return;
                          }
                          cell.onKeyDown(event);
                        }}
                        key={key}
                        style={{ left }}
                        className={cn(
                          "whitespace-pre-wrap p-2 [&_button]:max-w-full [&_button]:whitespace-normal [&_select]:max-w-full [&_select]:min-w-0",
                          pinned && "sticky z-[1] bg-background",
                        )}
                      >
                        {renderListCell(c, key)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </GridColumnContextMenu>
    </GridCellContextMenu>
  );
}

export function CasesSection({
  projectId,
  designId,
  version,
  dirty = false,
  onEditDesign,
  onPendingChange,
  onWorkspaceChange,
}: {
  projectId: number;
  designId: number;
  version: number;
  dirty?: boolean;
  onEditDesign?: (itemId: string, tableId?: string) => void;
  onPendingChange?: (value: boolean) => void;
  onWorkspaceChange?: (active: boolean) => void;
}) {
  const permissions = useDesignPermissions(projectId);
  const params = useSearchParams();
  const path = usePathname();
  const requestedId = params.get("case");
  const requestedExecution = params.get("execution");
  const preference = onEditDesign ? "generated-cases" : "test-execution";
  const [standardDensity, setDensity] = useGridDensity(projectId, preference);
  const [viewportWidth, setViewportWidth] = useState(0);
  const columns = useOrderedGridColumns<CaseListColumn>(
    projectId,
    `${preference}:columns`,
    caseColumns,
    "code",
    "content",
    { fill: { available: viewportWidth, candidates: ["content"] } },
  );
  const client = useQueryClient();
  const { confirm, confirmDialogProps } = useConfirmAction();
  const { query, issueLinks, currentDesign } = useCaseSources(
    projectId,
    designId,
    version,
  );
  const [selected, setSelected] = useState<TestCaseRead | null>(null);
  const detailTrigger = useRef<string | null>(null);
  const detailList = useRef<HTMLDivElement | null>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const inWorkspace = selected !== null;
  const runHeading = useRef<HTMLHeadingElement>(null);
  const accessNotice = useRef<HTMLElement>(null);
  const checkedStatus = useRef<string | null>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const [runIds, setRunIds] = useState<string[]>([]);
  const [evidencePending, setEvidencePending] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [uncertain, setUncertain] = useState<CaseAttempt | null>(null);
  const [refreshPending, setRefreshPending] = useState<SavedCase | null>(null);
  const running = useRef(false);
  const [reviewCase, setReviewCase] = useState<TestCaseRead | null>(null);
  const [caseDirty, setCaseDirty] = useState(false);
  const [conflict, setConflict] = useState<CaseConflict | null>(null);
  const comparison = conflict && compareCaseResults(conflict);
  const conflictTarget = useRef<string | null>(null);
  const conflictTitle = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  const queryFromUrl = params.get("caseQuery") ?? "";
  const requestedSort = params.get("caseSort") ?? "";
  const order = useMemo(
    () => parseListOrder(requestedSort, caseOrderFields),
    [requestedSort],
  );
  const sort = order ? requestedSort : "";
  const [filter, setFilter] = useListSearchInput(queryFromUrl);
  const targetItem = params.get("caseItem") ?? "";
  const targetFilter = currentDesign.isSuccess
    ? (currentDesign.data.items.find((item) => item.id === targetItem)
        ?.target_feature ?? "")
    : "";
  const statusFilter =
    caseStatusItems.find(({ key }) => key === params.get("caseStatus"))?.key ??
    "";
  const onlyStale = params.get("stale") === "1";
  const unlinkedNg = params.get("unlinkedNg") === "1";
  const activeOnly = params.get("activeOnly") === "1";
  const issueTaskId = positiveCaseParameter(params.get("issueTask"));
  // A missing dependency is not an empty result. Do not freeze a partial run
  // queue or expose a stale selection while resolving the active filters.
  const needsIssues = Boolean(issueTaskId || unlinkedNg);
  const checkingFilters =
    (!!targetItem && currentDesign.isPending) ||
    (needsIssues && issueLinks.isPending);
  const ready =
    query.isSuccess &&
    (!targetItem || currentDesign.isSuccess) &&
    (!needsIssues || issueLinks.isSuccess);
  useEffect(() => {
    const table = detailList.current;
    if (!ready || inWorkspace || !table) return;
    const measure = () => setViewportWidth(table.clientWidth);
    const resize = new ResizeObserver(measure);
    measure();
    resize.observe(table);
    return () => resize.disconnect();
  }, [inWorkspace, ready]);
  const page =
    filter !== queryFromUrl
      ? 0
      : (positiveCaseParameter(params.get("casePage")) ?? 1) - 1;
  const filters: CaseFilters = {
    query: filter,
    sort,
    targetItem,
    status: statusFilter,
    activeOnly,
    issueTaskId,
    onlyStale,
    onlyUnlinkedNg: unlinkedNg,
    page,
  };
  const currentHref = path + "?" + params.toString();
  const listHref = caseListHref(currentHref, filters);

  function replaceFilters(next: CaseFilters) {
    if (next.query !== filter) setFilter(next.query ?? "");
    history.replaceState(
      null,
      "",
      caseListHref(currentHref, next) + location.hash,
    );
  }
  function changeFilters(changes: CaseFilters) {
    replaceFilters({ ...filters, page: 0, ...changes });
  }

  // Filter immediately. Only the URL waits for typing to pause.
  useEffect(() => {
    if (queryFromUrl === filter || requestedId || inWorkspace) return;
    const timer = window.setTimeout(() => {
      const url = new URL(location.href);
      if (url.pathname + "?" + url.searchParams.toString() === currentHref)
        history.replaceState(null, "", listHref + url.hash);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [queryFromUrl, filter, requestedId, inWorkspace, currentHref, listHref]);
  const selectedFilters: AppliedFilter[] = [];
  if (activeOnly)
    selectedFilters.push({
      key: "active",
      label: "集計対象の有効ケース",
      onRemove: () => changeFilters({ activeOnly: false }),
    });
  if (issueTaskId)
    selectedFilters.push({
      key: "linked",
      label: "関連Issue #" + issueTaskId,
      onRemove: () => changeFilters({ issueTaskId: undefined }),
    });
  if (filter)
    selectedFilters.push({
      key: "search",
      label: `検索「${filter}」`,
      onRemove: () => changeFilters({ query: "" }),
    });
  if (targetItem)
    selectedFilters.push({
      key: "target",
      label: targetFilter
        ? "対象 " + targetFilter
        : currentDesign.isPending
          ? "対象を確認中"
          : currentDesign.isError
            ? "対象を確認できません"
            : "対象が見つかりません",
      onRemove: () => changeFilters({ targetItem: "" }),
    });
  if (statusFilter)
    selectedFilters.push({
      key: "status",
      label: caseStatusByKey[statusFilter].label,
      onRemove: () => changeFilters({ status: "" }),
    });
  if (onlyStale)
    selectedFilters.push({
      key: "impact",
      label: "影響ありのみ",
      onRemove: () => changeFilters({ onlyStale: false }),
    });
  if (unlinkedNg)
    selectedFilters.push({
      key: "issue",
      label: "NG / Issue未登録のみ",
      onRemove: () => changeFilters({ onlyUnlinkedNg: false }),
    });
  const pinnedColumns = columns.columns.filter(
    (column) => column.visible && column.fixed,
  );
  const fixedOffsets = new Map<CaseListColumn, number>();
  let fixedWidth = 0;
  for (const column of pinnedColumns) {
    if (fixedWidth + columns.widths[column.id] > viewportWidth - 120) break;
    fixedOffsets.set(column.id, fixedWidth);
    fixedWidth += columns.widths[column.id];
  }
  const reviewDiffRows = reviewCase?.acknowledged_source
    ? getCaseDesignDiff(
        reviewCase.acknowledged_source as CaseSource,
        sourceOf(reviewCase),
      )
    : [];
  const accessLost =
    query.error instanceof ApiError && [403, 404].includes(query.error.status);
  const cases = accessLost ? [] : (query.data ?? []);
  const issueCountByCase = new Map<string, number>();
  for (const link of issueLinks.isSuccess ? issueLinks.data : []) {
    issueCountByCase.set(
      link.case_id,
      (issueCountByCase.get(link.case_id) ?? 0) + 1,
    );
  }
  const targetByItem = new Map(
    (currentDesign.isSuccess ? currentDesign.data.items : []).map((item) => [
      item.id,
      item.target_feature,
    ]),
  );
  const currentTarget = (testCase: TestCaseRead) =>
    targetByItem.get(sourceOf(testCase).item.id) ?? "";
  const targets = [
    ...new Set(
      cases
        .filter((c) => c.active)
        .map(currentTarget)
        .filter(Boolean),
    ),
  ].sort();
  // Keep API order by default. Sort the full result before paging. The run
  // queue captures IDs at entry and must not reorder when a status changes.
  const orderedCases = useMemo(
    () =>
      orderList(accessLost ? [] : (query.data ?? []), caseOrderFields, order),
    [accessLost, query.data, order],
  );
  const filtered = orderedCases.filter(
    (c) =>
      (!activeOnly || c.active) &&
      (!onlyStale || c.stale) &&
      (!unlinkedNg ||
        (issueLinks.data !== undefined &&
          c.status === "failed" &&
          !issueCountByCase.has(c.id))) &&
      (!issueTaskId ||
        issueLinks.data?.some(
          (link) => link.case_id === c.id && link.task_id === issueTaskId,
        )) &&
      (!statusFilter || c.status === statusFilter) &&
      (!targetItem || (!!targetFilter && currentTarget(c) === targetFilter)) &&
      `${sourceOf(c).item.code} ${sourceOf(c).item.target_feature} ${sourceOf(c).item.content} ${sourceOf(c).pattern_table?.name ?? ""} ${sourceOf(c).pattern?.code ?? ""}`.includes(
        filter,
      ),
  );
  const { currentPage, visibleCases } = caseWindow(
    filtered,
    page,
    casePageSize,
  );
  const detailHref = (id: string) =>
    listHref +
    (listHref.includes("?") ? "&" : "?") +
    "case=" +
    encodeURIComponent(id);
  const workspaceActive = selected !== null;
  useEffect(() => {
    onWorkspaceChange?.(workspaceActive);
    return () => onWorkspaceChange?.(false);
  }, [onWorkspaceChange, workspaceActive]);
  const blocked =
    busy || evidencePending || !!uncertain || !!refreshPending || accessLost;
  const pending =
    caseDirty || evidencePending || busy || (!!selected && !!uncertain);
  useEffect(() => {
    onPendingChange?.(pending);
    return () => onPendingChange?.(false);
  }, [onPendingChange, pending]);
  useEffect(() => {
    if (!pending) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const warn = () =>
      toast.info(
        "実行情報の保存と証跡の添付を完了するか、入力を取り消してから移動してください。",
      );
    // A client-side link can leave the workspace without firing beforeunload.
    // Queue links already ask before changing the current case.
    const guardLink = (event: MouseEvent) => {
      const target = sameTabLink(event);
      if (
        !target ||
        (target.local && target.link.hasAttribute("data-case-detail"))
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      warn();
    };
    // Back within this document must not discard an unsaved result or a file awaiting upload.
    const savedUrl = new URL(window.location.href);
    const traverse = (event: NavigateEvent) => {
      if (!draftTraversal(event, window.location)) return;
      event.preventDefault();
      warn();
    };
    // Navigation API で移動を取り消せない場合だけ従来の復帰処理を使う。
    const guardHistory = (event: PopStateEvent) => {
      if (
        location.pathname === savedUrl.pathname &&
        location.search === savedUrl.search
      )
        return;
      event.stopImmediatePropagation();
      history.pushState(null, "", savedUrl);
      warn();
    };
    window.addEventListener("click", guardLink, true);
    window.addEventListener("beforeunload", guard);
    window.addEventListener("popstate", guardHistory, true);
    window.navigation?.addEventListener("navigate", traverse, true);
    return () => {
      window.removeEventListener("click", guardLink, true);
      window.removeEventListener("beforeunload", guard);
      window.removeEventListener("popstate", guardHistory, true);
      window.navigation?.removeEventListener("navigate", traverse, true);
    };
  }, [pending]);
  useEffect(() => {
    if (selected?.id) runHeading.current?.focus();
  }, [selected?.id]);

  useEffect(() => {
    const id = checkedStatus.current;
    if (!id || busy) return;
    if (accessNotice.current) {
      checkedStatus.current = null;
      accessNotice.current.focus();
      return;
    }
    if (uncertain || refreshPending || conflict) return;
    checkedStatus.current = null;
    // Preserve a deliberate move to another control while the request was pending.
    if (document.activeElement === document.body) focusCase(id);
  }, [busy, uncertain, refreshPending, conflict, accessLost]);

  function focusCase(id: string) {
    const status = detailList.current?.querySelector<HTMLSelectElement>(
      '[data-grid-row="' +
        CSS.escape(id) +
        '"][data-grid-column="status"] select',
    );
    const target =
      runHeading.current ?? status ?? detailList.current ?? searchField.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  const runCases = new Map(selected ? cases.map((row) => [row.id, row]) : []);
  // The confirmed response can be newer than the cached list during a failed read.
  const listed = selected && runCases.get(selected.id);
  if (selected && listed && listed.version < selected.version)
    runCases.set(selected.id, selected);
  const runQueue = runIds.flatMap((id) => {
    const row = runCases.get(id);
    return row ? [row] : [];
  });
  const runIndex = runQueue.findIndex(({ id }) => id === selected?.id);
  const following = runQueue
    .slice(runIndex + 1)
    .find((candidate) => candidate.active);

  function focusPrevious() {
    requestAnimationFrame(() => {
      const id = detailTrigger.current;
      const trigger =
        id &&
        detailList.current?.querySelector<HTMLElement>(
          '[data-case-detail="' + CSS.escape(id) + '"]',
        );
      if (trigger) {
        trigger.focus({ preventScroll: true });
        trigger.scrollIntoView({ block: "nearest", inline: "nearest" });
      } else
        (startButton.current ?? detailList.current)?.focus({
          preventScroll: true,
        });
    });
  }

  const [appliedId, setAppliedId] = useState<string | null>(null);
  if (ready && !pending && requestedId !== appliedId) {
    setAppliedId(requestedId);
    if (requestedId !== (selected?.id ?? null)) {
      const row = requestedId
        ? cases.find((candidate) => candidate.id === requestedId)
        : undefined;
      setRefreshPending(null);
      setSelected(row ?? null);
      setRunIds(row ? runCaseIds(filtered, row.id) : []);
      setSaveFailed(false);
    }
  }

  const wasInWorkspace = useRef(false);
  useEffect(() => {
    if (wasInWorkspace.current && !workspaceActive) focusPrevious();
    wasInWorkspace.current = workspaceActive;
  }, [workspaceActive]);

  function openWorkspace(row: TestCaseRead) {
    if (blocked || running.current) return;
    if (location.pathname + location.search !== listHref)
      history.replaceState(null, "", listHref);
    history.pushState({ testCaseList: listHref }, "", detailHref(row.id));
    setRunIds(runCaseIds(filtered, row.id));
    setSelected(row);
    setSaveFailed(false);
  }

  function selectInRun(row: TestCaseRead) {
    const fromList = history.state?.testCaseList;
    history.replaceState(
      fromList ? { testCaseList: fromList } : null,
      "",
      detailHref(row.id),
    );
    setSelected(row);
  }

  function navigateWorkspace(next: TestCaseRead | null, action?: () => void) {
    if (busy || evidencePending || (next && blocked)) return;
    const apply = () => {
      setCaseDirty(false);
      setSaveFailed(false);
      setRefreshPending(null);
      setUncertain(null);
      if (next) selectInRun(next);
      else {
        setSelected(null);
        if (!action && history.state?.testCaseList === listHref) history.back();
        else history.replaceState(null, "", listHref);
        action?.();
      }
    };
    if (caseDirty || uncertain)
      confirm({
        title: uncertain
          ? "保存結果が未確認です"
          : "未保存の実行情報があります",
        description: uncertain
          ? "入力を破棄して一覧に戻りますか？ 保存済みの実行結果は取り消されません。再実行前に履歴を確認してください。"
          : "入力した実行結果を破棄して移動しますか？",
        confirmLabel: "破棄して移動",
        destructive: true,
        onConfirm: apply,
      });
    else apply();
  }

  function invalidateProgress() {
    return client.invalidateQueries({
      queryKey: ["test-progress", projectId, designId],
    });
  }

  async function readAfterSave(saved: SavedCase, confirmed?: TestCaseRead) {
    const result = await query.refetch();
    const outcome = resolveSavedCase(
      saved,
      result.isSuccess ? result.data : undefined,
    );
    if (outcome.kind === "retry") {
      if (confirmed && selected?.id === confirmed.id) setSelected(confirmed);
      setRefreshPending(saved);
      return;
    }
    setRefreshPending(null);
    if (selected && outcome.kind !== "advance") setSelected(outcome.current);
    if (outcome.kind === "changed") {
      toast.info(
        "保存後にケースが再度更新されました。最新の結果を確認してください。",
      );
    } else if (outcome.kind === "unavailable") {
      toast.info(
        "保存しました。次のケースは実行対象外です。移動先を選び直してください。",
      );
    } else {
      if (outcome.kind === "advance") selectInRun(outcome.next);
      toast.success("テストケースを更新しました");
    }
  }

  async function run(
    action: () => Promise<TestCaseRead>,
    execution?: CaseAttempt,
  ) {
    if (running.current || blocked) return;
    checkedStatus.current = execution?.before.id ?? null;
    running.current = true;
    setBusy(true);
    setSaveFailed(false);
    try {
      let saved: TestCaseRead;
      try {
        saved = await action();
      } catch (error) {
        if (execution && mutationFailure(error) === "unknown") {
          setUncertain(execution);
          return;
        }
        const current =
          error instanceof ApiError && error.code === "VERSION_CONFLICT"
            ? (error.data as { current?: TestCaseRead }).current
            : undefined;
        const before = execution?.before ?? selected;
        if (before && current && isNewerCase(before, current)) {
          setReviewCase(null);
          setConflict({
            before,
            latest: current,
            input: execution?.data,
            inline: !selected,
          });
          if (!selected) {
            await Promise.all([query.refetch(), invalidateProgress()]);
          }
        } else if (current && !execution && !selected) {
          setReviewCase(null);
          toast.info(
            "このケースは更新されています。最新の一覧を確認してください。",
          );
          await Promise.all([query.refetch(), invalidateProgress()]);
        } else {
          if (selected && execution) setSaveFailed(true);
          toast.error(
            error instanceof Error ? error.message : "更新できませんでした",
          );
        }
        return;
      }

      // Wait for the destination before mounting history for a different version.
      if (selected?.id === saved.id) setCaseDirty(false);
      setReviewCase(null);
      await Promise.all([
        readAfterSave(
          { id: saved.id, version: saved.version, nextId: execution?.nextId },
          saved,
        ),
        invalidateProgress(),
      ]);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  function saveResult(
    value: TestCaseRead,
    data: TestCaseUpdate,
    advance: boolean,
  ) {
    const source = sourceOf(value);
    return run(() => updateCase(projectId, designId, value.id, data), {
      before: value,
      data,
      nextId: advance ? following?.id : undefined,
      inlineLabel: selected
        ? undefined
        : [source.item.code, source.pattern?.code].filter(Boolean).join(" "),
    });
  }

  async function reconcileResult() {
    if (running.current || evidencePending || accessLost) return;
    checkedStatus.current = refreshPending?.id ?? uncertain?.before.id ?? null;
    running.current = true;
    setBusy(true);
    try {
      if (refreshPending) return await readAfterSave(refreshPending);
      if (!uncertain) return;
      const result = await query.refetch({ throwOnError: true });
      const latest = result.data?.find(({ id }) => id === uncertain.before.id);
      if (
        !latest ||
        latest.design_id !== uncertain.before.design_id ||
        (latest.version !== uncertain.data.version &&
          !isNewerCase(uncertain.before, latest))
      ) {
        toast.error("ケースを取得できませんでした。再確認してください。");
        return;
      }
      setUncertain(null);
      if (isNewerCase(uncertain.before, latest)) {
        setConflict({
          before: uncertain.before,
          input: uncertain.data,
          latest,
          inline: uncertain.inlineLabel !== undefined,
          reconciled: true,
        });
        await invalidateProgress();
      } else if (uncertain.inlineLabel !== undefined) {
        toast.info(
          uncertain.inlineLabel +
            " の現在の状態は「" +
            caseStatusByKey[latest.status].label +
            "」です。",
        );
      } else {
        toast.info("保存は確認できませんでした。入力を保持しました。");
      }
    } catch {
      toast.error("保存結果を取得できませんでした。再確認してください。");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  function closeConflict() {
    conflictTarget.current = conflict?.before.id ?? null;
    checkedStatus.current = null;
    setConflict(null);
  }

  async function loadComparedCase() {
    if (!conflict || selected?.id !== conflict.before.id || accessLost) return;
    const result = await query.refetch();
    const latest =
      result.isSuccess && result.data.find((row) => row.id === selected.id);
    if (
      !latest ||
      !isNewerCase(conflict.before, latest) ||
      latest.version < conflict.latest.version
    ) {
      throw new Error(
        "最新のケースを取得できませんでした。入力を保持しています。",
      );
    }
    // 確認ダイアログを開いている間に別の実行があれば、破棄する前にもう一度比較する。
    if (latest.version !== conflict.latest.version) {
      setConflict({ ...conflict, latest, updated: true });
      return;
    }
    setSelected(latest);
    setCaseDirty(false);
    setSaveFailed(false);
    closeConflict();
    void invalidateProgress();
  }

  function acknowledge(caseToAcknowledge: TestCaseRead) {
    return run(() =>
      refreshCase(projectId, designId, caseToAcknowledge.id, {
        version: caseToAcknowledge.version,
      }),
    );
  }
  async function openReview(caseToReview: TestCaseRead) {
    const latest = await query.refetch();
    const current =
      latest.isSuccess && latest.data.find((row) => row.id === caseToReview.id);
    if (!current) {
      toast.error("最新のテストケースを取得できませんでした");
    } else if (current.active && !current.stale) {
      toast.info("このテストケースの設計変更は確認済みです");
    } else {
      setReviewCase(current);
    }
  }
  function renderListCell(
    c: TestCaseRead,
    key: Exclude<CaseListColumn, "code">,
  ) {
    const s = sourceOf(c);
    switch (key) {
      case "content":
        return (
          <span className="line-clamp-2 wrap-anywhere">
            <Link
              prefetch={false}
              href={detailHref(c.id)}
              data-grid-native-selection=""
              data-case-detail={"title-" + c.id}
              title={s.item.content}
              className="rounded-sm font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
              onNavigate={(event) => {
                event.preventDefault();
                detailTrigger.current = "title-" + c.id;
                openWorkspace(c);
              }}
            >
              {s.item.content || s.item.code}
            </Link>
          </span>
        );
      case "pattern":
        return (
          <div className="max-h-16 max-w-64 overflow-hidden wrap-anywhere">
            <PatternDetails source={s} />
          </div>
        );
      case "expected_result":
        return (
          <>
            <span
              className="line-clamp-2 max-w-64 wrap-anywhere"
              title={s.item.expected_result}
            >
              {s.item.expected_result || (expectations(s).length ? "" : "－")}
            </span>
            {expectations(s).length > 0 && (
              <span className="text-xs text-muted-foreground">
                期待値 {expectations(s).length}件
              </span>
            )}
          </>
        );
      case "status":
        return (
          <CaseStatusSelect
            label={`${s.item.code} ${s.pattern?.code ?? ""} 状態`}
            value={c.status}
            disabled={!permissions.execute || blocked}
            onChange={(status) =>
              void saveResult(
                c,
                {
                  version: c.version,
                  status,
                  actual_result: c.actual_result,
                  notes: c.notes,
                },
                false,
              )
            }
          />
        );
      case "impact":
        return (
          <CaseSourceStatus c={c} blocked={blocked} openReview={openReview} />
        );
      case "actions":
        return (
          <>
            <Button
              variant="outline"
              size="sm"
              aria-label={`${s.item.code} ${s.pattern?.code ?? ""} 詳細・結果`.replace(
                /\s+/g,
                " ",
              )}
              disabled={blocked}
              data-case-detail={c.id}
              onClick={() => {
                detailTrigger.current = c.id;
                openWorkspace(c);
              }}
            >
              詳細・結果
            </Button>
            <div className="mt-1 flex flex-wrap gap-1 text-xs">
              {c.actual_result?.trim() && (
                <span
                  className="rounded bg-muted px-1"
                  title="実行結果が登録されています"
                >
                  結果あり
                </span>
              )}
              {c.notes?.trim() && (
                <span
                  className="rounded bg-muted px-1"
                  title="備考が登録されています"
                >
                  備考あり
                </span>
              )}
              {(issueCountByCase.get(c.id) ?? 0) > 0 && (
                <span className="rounded bg-muted px-1">
                  Issue {issueCountByCase.get(c.id)}件
                </span>
              )}
              {issueLinks.isSuccess &&
                c.status === "failed" &&
                !issueCountByCase.has(c.id) && (
                  <span className="rounded border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-1 text-[var(--status-warning-fg)]">
                    Issue未登録
                  </span>
                )}
            </div>
          </>
        );
      default:
        return (
          <span className="line-clamp-2 wrap-anywhere" title={s.item[key]}>
            {s.item[key] || "－"}
          </span>
        );
    }
  }

  const loadError = query.error ? (
    <DataLoadError
      resourceName="テストケース"
      error={query.error}
      isRetrying={query.isFetching}
      onRetry={() => void query.refetch()}
    />
  ) : null;
  if (accessLost && !caseDirty && !evidencePending) {
    return (
      <section
        ref={accessNotice}
        tabIndex={-1}
        aria-label="テストケースの閲覧エラー"
        className="flex min-w-0 flex-col items-start gap-3 focus-visible:outline-2 focus-visible:outline-ring"
      >
        {selected && (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => navigateWorkspace(null)}
          >
            ケース一覧に戻る
          </Button>
        )}
        {refreshPending && (
          <p role="status">保存済み v{refreshPending.version}</p>
        )}
        {uncertain && (
          <p role="status">
            保存結果を確認できません。再実行前に履歴を確認してください。
          </p>
        )}
        {loadError}
      </section>
    );
  }

  const recovery = accessLost ? (
    loadError
  ) : refreshPending ? (
    <SaveResultCheck
      title="テストケースを保存しました"
      message="最新のケース一覧を取得できませんでした。保存した内容は再送せず、一覧だけを読み直します。"
      readLabel={
        refreshPending.nextId ? "一覧を再取得して次へ" : "一覧を再取得"
      }
      fetching={busy || evidencePending}
      failed={false}
      onRead={() => void reconcileResult()}
    >
      <p>保存済み v{refreshPending.version}</p>
    </SaveResultCheck>
  ) : uncertain ? (
    <SaveResultCheck
      readLabel="保存結果を確認"
      fetching={busy || evidencePending}
      failed={!!query.error}
      onRead={() => void reconcileResult()}
    >
      <p>
        {uncertain.inlineLabel} 選択した状態「
        {caseStatusByKey[uncertain.data.status].label}
        」の保存先を読み直してください。
      </p>
    </SaveResultCheck>
  ) : null;

  return (
    <section className="flex min-w-0 flex-col gap-4">
      {!selected ? (
        <>
          {recovery}
          <div className="flex flex-wrap items-center gap-3">
            {query.isSuccess && (
              <span className="text-sm">
                現在の生成対象 {cases.filter((c) => c.active).length}件 /
                過去の結果を保持 {cases.filter((c) => !c.active).length}件 /
                設計変更の影響あり {cases.filter((c) => c.stale).length}件
              </span>
            )}
            {permissions.execute && (
              <Button
                type="button"
                size="sm"
                ref={startButton}
                disabled={
                  blocked || !ready || !filtered.some((row) => row.active)
                }
                onClick={() => {
                  detailTrigger.current = null;
                  const first = filtered.find((row) => row.active);
                  if (first) openWorkspace(first);
                }}
              >
                連続実行を開始
              </Button>
            )}
            {dirty && (
              <span className="text-sm text-muted-foreground">
                設計を保存するとケースへ自動反映されます
              </span>
            )}
          </div>
          <GridToolbar label="テストケースの検索と表示設定">
            <Input
              ref={searchField}
              aria-label="ケース検索"
              className="max-w-sm"
              placeholder="項目ID・対象画面/機能・内容・パターンで検索"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            {targets.length > 0 && (
              <select
                aria-label="対象画面・機能で絞り込み"
                className="min-w-0 max-w-full rounded-md border bg-background p-2 text-sm"
                value={targetFilter}
                onChange={(e) => {
                  const target = e.target.value;
                  changeFilters({
                    targetItem: target
                      ? (currentDesign.data?.items.find(
                          (item) => item.target_feature === target,
                        )?.id ?? "")
                      : "",
                  });
                }}
              >
                <option value="">すべての対象画面・機能</option>
                {targets.map((target) => (
                  <option key={target} value={target}>
                    {target}
                  </option>
                ))}
              </select>
            )}
            <select
              aria-label="状態で絞り込み"
              className="rounded-md border bg-background p-2 text-sm"
              value={statusFilter}
              onChange={(e) => {
                changeFilters({
                  status: e.target.value as TestCaseRead["status"] | "",
                });
              }}
            >
              <option value="">すべての状態</option>
              {caseStatusItems.map(({ key, label }) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={onlyStale}
                onChange={(e) => {
                  changeFilters({ onlyStale: e.target.checked });
                }}
              />
              影響ありのみ
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={unlinkedNg}
                onChange={(event) => {
                  changeFilters({ onlyUnlinkedNg: event.target.checked });
                }}
              />
              NG / Issue未登録のみ
            </label>
            {!query.isPending && !query.error && (
              <>
                <ListOrderControl
                  fields={caseOrderFields}
                  order={order}
                  onChange={(value) => changeFilters({ sort: value })}
                  allowDefault
                />
                <OrderedGridColumnSettings
                  {...columns}
                  widthLimited={fixedOffsets.size !== pinnedColumns.length}
                />
                <GridDensityButton
                  standard={standardDensity}
                  onChange={setDensity}
                />
              </>
            )}
            {ready && (
              <TableCopyButton
                count={visibleCases.length}
                label="表示中のケースをコピー"
                getRows={() => [
                  [
                    "項目番号",
                    ...itemColumns.slice(1, 7).map(([, label]) => label),
                    "パターン",
                    "期待値",
                    "状態",
                  ],
                  ...visibleCases.map((testCase) => [
                    caseCellValue(testCase, "code"),
                    ...itemColumns
                      .slice(1, 7)
                      .map(([key]) => sourceOf(testCase).item[key]),
                    caseCellValue(testCase, "pattern"),
                    caseCellValue(testCase, "expected_result"),
                    caseCellValue(testCase, "status"),
                  ]),
                ]}
              />
            )}
          </GridToolbar>
          <AppliedFilters
            filters={selectedFilters}
            returnFocus={() =>
              searchField.current?.focus({ preventScroll: true })
            }
            onReset={() => replaceFilters({ sort })}
          />
          {ready &&
            requestedId &&
            !cases.some((row) => row.id === requestedId) && (
              <p role="status" className="text-sm">
                指定したケースはこの設計書で確認できません。ケース一覧から選び直してください。
              </p>
            )}
          {query.isPending && <p role="status">テストケースを読み込み中…</p>}
          {!recovery && loadError}
          {query.isSuccess && checkingFilters && (
            <p role="status">絞り込み条件を確認中…</p>
          )}
          {currentDesign.isError && (
            <DataLoadError
              resourceName="対象画面・機能"
              error={currentDesign.error}
              isRetrying={currentDesign.isFetching}
              onRetry={() => void currentDesign.refetch()}
            />
          )}
          {issueLinks.isError && (
            <DataLoadError
              resourceName="関連Issue"
              error={issueLinks.error}
              isRetrying={issueLinks.isFetching}
              onRetry={() => void issueLinks.refetch()}
            />
          )}
          {ready && (
            <CaseListGrid
              order={order}
              scope={JSON.stringify([
                projectId,
                designId,
                preference,
                currentPage,
                sort,
                filter,
                targetFilter,
                statusFilter,
                onlyStale,
                unlinkedNg,
                activeOnly,
                issueTaskId,
              ])}
              detailList={detailList}
              visibleCases={visibleCases}
              columns={columns}
              standardDensity={standardDensity}
              fixedOffsets={fixedOffsets}
              fixedWidth={fixedWidth}
              openDetail={(row) => {
                detailTrigger.current = "title-" + row.id;
                openWorkspace(row);
              }}
              renderListCell={renderListCell}
            />
          )}
          {ready && !filtered.length && (
            <p className="text-sm text-muted-foreground">
              {cases.length
                ? "条件に一致するテストケースはありません。絞り込み条件を確認してください。"
                : "テストケースはまだありません。テスト項目を保存すると自動で生成されます。パターン表の紐付けは任意です。"}
            </p>
          )}
          {ready && filtered.length > 0 && (
            <DataPagination
              page={currentPage + 1}
              pageSize={casePageSize}
              total={filtered.length}
              currentCount={visibleCases.length}
              isFetching={query.isFetching}
              onPageChange={(value) => changeFilters({ page: value - 1 })}
            />
          )}
        </>
      ) : (
        <section
          aria-label="連続実行"
          className="@container/run min-w-0 rounded-lg border bg-background"
        >
          <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy || evidencePending}
              onClick={() => navigateWorkspace(null)}
            >
              ケース一覧に戻る
            </Button>
            <div className="mr-auto min-w-0">
              <h2
                ref={runHeading}
                tabIndex={-1}
                className="font-semibold wrap-anywhere"
              >
                {sourceOf(selected).item.code}{" "}
                {sourceOf(selected).pattern?.code}
              </h2>
              <p className="text-xs text-muted-foreground wrap-anywhere">
                設計書 {currentDesign.data?.name ?? `#${designId}`}・現在版 v
                {currentDesign.data?.version ?? version}・ケース v
                {selected.version}
              </p>
            </div>
            <SaveStatus
              readOnly={!permissions.execute}
              saving={busy && !uncertain && !refreshPending}
              dirty={caseDirty}
              failed={saveFailed}
              unknown={!!uncertain}
              conflict={!!conflict}
              version={selected.version}
            />
          </header>
          {recovery && <div className="p-3">{recovery}</div>}
          <div className="grid min-w-0 @min-[46rem]/run:grid-cols-2 @min-[63rem]/run:grid-cols-[minmax(11rem,1fr)_minmax(0,2fr)_minmax(0,2fr)]">
            <aside className="min-w-0 border-b p-3 @min-[46rem]/run:col-span-2 @min-[63rem]/run:col-span-1 @min-[63rem]/run:border-r @min-[63rem]/run:border-b-0">
              <label
                className="mb-2 block text-sm font-medium @min-[63rem]/run:hidden"
                htmlFor="run-case-select"
              >
                ケース選択{" "}
                {runIndex >= 0 && `${runIndex + 1} / ${runQueue.length}`}
              </label>
              <select
                id="run-case-select"
                className="w-full rounded-md border bg-background p-2 text-sm @min-[63rem]/run:hidden"
                value={selected.id}
                disabled={blocked}
                onChange={(event) => {
                  const target = runQueue.find(
                    ({ id }) => id === event.target.value,
                  );
                  if (target) navigateWorkspace(target);
                }}
              >
                {runQueue.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {sourceOf(candidate).item.code}{" "}
                    {sourceOf(candidate).pattern?.code} ·{" "}
                    {caseStatusByKey[candidate.status].label}
                  </option>
                ))}
              </select>
              <div className="hidden space-y-2 @min-[63rem]/run:block">
                <h3 className="text-sm font-semibold">ケース選択</h3>
                <p className="text-xs text-muted-foreground">
                  {runIndex + 1} / {runQueue.length} ・実行済み{" "}
                  {runQueue.filter((row) => row.executed_at).length} 件
                </p>
                <ul className="max-h-[min(45dvh,24rem)] space-y-1 overflow-y-auto pr-1">
                  {runQueue.map((candidate) => {
                    const source = sourceOf(candidate);
                    const current = candidate.id === selected.id;
                    const label = (
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex flex-wrap items-center justify-between gap-x-1">
                          <span className="font-mono text-xs">
                            {source.item.code} {source.pattern?.code}
                          </span>
                          <CaseStatusBadge status={candidate.status} />
                        </span>
                        <span className="truncate text-xs">
                          {source.item.content || source.item.target_feature}
                        </span>
                      </span>
                    );
                    return (
                      <li key={candidate.id}>
                        <Button
                          className="h-auto min-h-10 w-full justify-start py-1.5 text-left"
                          variant={current ? "secondary" : "outline"}
                          aria-current={current ? "true" : undefined}
                          asChild={!blocked}
                          disabled={blocked || undefined}
                        >
                          {blocked ? (
                            label
                          ) : (
                            <Link
                              data-case-detail={"queue-" + candidate.id}
                              href={detailHref(candidate.id)}
                              prefetch={false}
                              onNavigate={(event) => {
                                event.preventDefault();
                                if (!current) navigateWorkspace(candidate);
                              }}
                              onKeyDown={(event) => {
                                if (
                                  event.key === " " &&
                                  !event.repeat &&
                                  !event.metaKey &&
                                  !event.ctrlKey &&
                                  !event.altKey &&
                                  !event.shiftKey
                                ) {
                                  event.preventDefault();
                                  if (!current) navigateWorkspace(candidate);
                                }
                              }}
                            >
                              {label}
                            </Link>
                          )}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </div>
              {following && (
                <p className="mt-2 text-xs text-muted-foreground">
                  次のケース {sourceOf(following).item.code}{" "}
                  {sourceOf(following).pattern?.code}
                </p>
              )}
            </aside>
            <section
              aria-label="ケースの仕様"
              className="min-w-0 space-y-4 border-b p-3 @min-[46rem]/run:border-r @min-[46rem]/run:border-b-0"
            >
              <h3 className="font-semibold">ケースの仕様</h3>
              <CaseSpecification
                value={selected}
                busy={blocked}
                onRefresh={
                  selected.stale || !selected.active
                    ? () => void openReview(selected)
                    : undefined
                }
              />
              {permissions.edit && onEditDesign && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={blocked}
                    onClick={() =>
                      navigateWorkspace(null, () =>
                        onEditDesign(sourceOf(selected).item.id),
                      )
                    }
                  >
                    元のテスト項目を編集
                  </Button>
                  {sourceOf(selected).pattern_table && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={blocked}
                      onClick={() => {
                        const source = sourceOf(selected);
                        navigateWorkspace(null, () =>
                          onEditDesign(
                            source.item.id,
                            source.pattern_table?.id,
                          ),
                        );
                      }}
                    >
                      パターン表を編集
                    </Button>
                  )}
                </div>
              )}
            </section>
            <section
              aria-label="実行結果と証跡"
              className="min-w-0 space-y-4 p-3"
            >
              <h3 className="font-semibold">実行結果と証跡</h3>
              <CaseForm
                key={`${selected.id}:${selected.version}`}
                value={selected}
                editable={permissions.execute}
                busy={blocked}
                canAdvance={!!following}
                onDirty={() => {
                  setCaseDirty(true);
                  setSaveFailed(false);
                }}
                onSave={(data, advance) =>
                  void saveResult(selected, data, advance)
                }
              />
              <CaseExecutionHistory
                key={selected.id}
                projectId={projectId}
                designId={designId}
                testCase={selected}
                savingResult={busy}
                editable={
                  permissions.execute &&
                  !accessLost &&
                  !uncertain &&
                  !refreshPending &&
                  !busy
                }
                currentSource={sourceOf(selected)}
                initialExecutionId={
                  selected.id === requestedId
                    ? (requestedExecution ?? undefined)
                    : undefined
                }
                onPendingChange={setEvidencePending}
              />
              {evidencePending && (
                <p role="status" className="text-sm">
                  ケースを移動するには、証跡の添付を完了するか取り消してください。
                </p>
              )}
            </section>
          </div>
        </section>
      )}
      <Dialog
        open={!!reviewCase}
        onOpenChange={(open) => {
          if (!open && !busy) setReviewCase(null);
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>設計変更の確認</DialogTitle>
            <DialogDescription>
              テスト項目 {reviewCase ? sourceOf(reviewCase).item.code : ""}
              {reviewCase?.active
                ? "について、ケースで前回確認した設計と最新の設計を比較してください。"
                : "の生成元は現在の設計から削除または無効化されています。"}
            </DialogDescription>
          </DialogHeader>
          {reviewCase && (
            <>
              {!reviewCase.active ? (
                <div className="flex flex-col gap-3">
                  <p role="status" className="rounded-md border p-3 text-sm">
                    最新の設計には、このケースに対応するテスト項目・組み合わせがありません。ケースに保持された直近の内容は以下のとおりです。
                  </p>
                  <dl className="grid gap-2 text-sm sm:grid-cols-[10rem_1fr]">
                    {getCaseDesignSummary(sourceOf(reviewCase)).map((field) => (
                      <div key={field.key} className="contents">
                        <dt className="font-medium">{field.label}</dt>
                        <dd className="whitespace-pre-wrap">{field.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : reviewCase.acknowledged_source ? (
                reviewDiffRows.length ? (
                  <ChangeLogDiffRows
                    rows={reviewDiffRows}
                    oldLabel="ケースで前回確認した内容"
                    newLabel="最新の設計内容"
                  />
                ) : (
                  <p className="rounded-md bg-muted p-3 text-sm">
                    表示名の差分はありません。参照先または設計の構造が変更されています。
                  </p>
                )
              ) : (
                <div className="flex flex-col gap-3">
                  <p role="status" className="rounded-md border p-3 text-sm">
                    このケースは変更前の設計内容が保存される前に影響を受けています。旧値は復元できないため、差分を表示できません。現在の内容を確認してください。
                  </p>
                  <dl className="grid gap-2 text-sm sm:grid-cols-[10rem_1fr]">
                    {getCaseDesignSummary(sourceOf(reviewCase)).map((field) => (
                      <div key={field.key} className="contents">
                        <dt className="font-medium">{field.label}</dt>
                        <dd className="whitespace-pre-wrap">{field.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
              {reviewCase.active && (
                <p className="text-xs text-muted-foreground">
                  確認済みにしても、実行状態・実際の結果・備考は変更されません。
                </p>
              )}
              {caseDirty && (
                <p
                  role="status"
                  className="text-sm text-[var(--status-warning-fg)]"
                >
                  実行情報に未保存の入力があります。確認済みにすると、その入力は破棄されます。
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => setReviewCase(null)}
                >
                  閉じる
                </Button>
                {reviewCase.active &&
                  reviewCase.stale &&
                  permissions.execute && (
                    <Button
                      disabled={busy}
                      onClick={() => {
                        if (caseDirty) {
                          confirm({
                            title: "未保存の実行情報があります",
                            description:
                              "確認済みにすると未保存の入力は失われます。先に結果を保存することもできます。",
                            confirmLabel: "破棄して確認済みにする",
                            destructive: true,
                            onConfirm: () => acknowledge(reviewCase),
                          });
                        } else void acknowledge(reviewCase);
                      }}
                    >
                      {busy
                        ? "確認中…"
                        : reviewCase.acknowledged_source
                          ? "確認済みにする"
                          : "現行内容を確認済みにする"}
                    </Button>
                  )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!conflict && !accessLost}
        onOpenChange={(open) => {
          if (!open) closeConflict();
        }}
      >
        <DialogContent
          className="max-h-[calc(100dvh-2rem)] grid-cols-1 grid-rows-[auto_minmax(8rem,1fr)_auto] overflow-y-auto overscroll-contain sm:max-w-3xl"
          onOpenAutoFocus={(event) => {
            if (conflictTitle.current) {
              event.preventDefault();
              conflictTitle.current.focus({ preventScroll: true });
            }
          }}
          onCloseAutoFocus={(event) => {
            const id = conflictTarget.current;
            if (!id) return;
            event.preventDefault();
            conflictTarget.current = null;
            focusCase(id);
          }}
        >
          <DialogHeader>
            <DialogTitle className="pe-6" tabIndex={-1} ref={conflictTitle}>
              テストケースが更新されています
            </DialogTitle>
            <DialogDescription className="wrap-anywhere">
              {conflict &&
                [
                  sourceOf(conflict.before).item.code,
                  sourceOf(conflict.before).pattern?.code,
                ]
                  .filter(Boolean)
                  .join(" ")}{" "}
              ・
              {conflict?.reconciled
                ? "保存の応答が届きませんでした。再送せず、現在の記録と照合してください。"
                : conflict?.inline
                  ? "選択した状態は保存されていません。最新の記録と比較してください。"
                  : "自分の入力は保持されています。最新版を読み込む前に、必要な入力をコピーしてください。"}
            </DialogDescription>
            {conflict?.updated && (
              <p role="status" className="text-sm font-medium">
                比較中に再度更新されました。入力を保持しています。新しい版を確認してください。
              </p>
            )}
          </DialogHeader>
          <div
            role="region"
            aria-label="実行結果の比較"
            tabIndex={0}
            key={conflict?.latest.version}
            className="min-w-0 overflow-y-auto rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
          >
            {comparison ? (
              <GridChangeComparison comparison={comparison} showFieldLabels />
            ) : (
              <p className="whitespace-pre-wrap text-sm wrap-anywhere">
                最新の結果：{conflict?.latest.actual_result || "記録なし"}
              </p>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              className="h-auto min-h-8 max-w-full py-1 whitespace-normal"
              onClick={closeConflict}
            >
              {conflict?.inline ? "一覧に戻る" : "入力に戻る"}
            </Button>
            {!conflict?.inline && (
              <Button
                className="h-auto min-h-8 max-w-full py-1 whitespace-normal"
                onClick={() =>
                  confirm({
                    title: "未保存の結果を破棄しますか？",
                    description:
                      "最新のケースを読み込みます。自分の入力内容は失われます。",
                    confirmLabel: "破棄して読み込む",
                    destructive: true,
                    onConfirm: loadComparedCase,
                  })
                }
              >
                最新のケースを読み込む
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog {...confirmDialogProps} />
    </section>
  );
}

function CaseSpecification({
  value,
  busy,
  onRefresh,
}: {
  value: TestCaseRead;
  busy: boolean;
  onRefresh?: () => void;
}) {
  const s = sourceOf(value);
  return (
    <div className="flex flex-col gap-4">
      {(!value.active || value.stale) && (
        <p role="status" className="text-sm">
          ⚠{" "}
          {!value.active
            ? "生成元が削除・無効になっています。実行結果は保持されています。"
            : "テスト設計が変更されています。最新の内容を確認し、必要なら再実行してください。"}
        </p>
      )}
      <dl className="grid grid-cols-[min(10em,46%)_minmax(0,1fr)] gap-2 text-sm wrap-anywhere">
        {itemColumns.slice(1).map(([key, label]) => (
          <div key={key} className="contents">
            <dt className="font-medium">{label}</dt>
            <dd className="whitespace-pre-wrap wrap-anywhere">
              {s.item[key] || "-"}
            </dd>
          </div>
        ))}
        {Object.entries(s.item.custom_values ?? {}).map(([key, val]) => (
          <div key={key} className="contents">
            <dt>{s.columns?.[key] ?? key}</dt>
            <dd className="whitespace-pre-wrap wrap-anywhere">{val}</dd>
          </div>
        ))}
      </dl>
      {s.pattern && <PatternDetails source={s} />}
      <h3 className="text-sm font-semibold">実行情報</h3>
      <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-2 text-sm">
        <dt className="font-medium">実行者</dt>
        <dd>
          <UserDisplay
            name={value.executed_by_name}
            src={value.executed_by_avatar_url}
            emptyLabel="実行者不明"
          />
        </dd>
        <dt className="font-medium">実行日時</dt>
        <dd>
          {value.executed_at
            ? new Intl.DateTimeFormat("ja-JP", {
                dateStyle: "medium",
                timeStyle: "short",
              }).format(new Date(value.executed_at))
            : "－"}
        </dd>
      </dl>
      {expectations(s).map((expected) => (
        <p key={expected.id} className="whitespace-pre-wrap text-sm">
          ● 期待値：{expected.name}
        </p>
      ))}
      {onRefresh && (
        <Button variant="outline" disabled={busy} onClick={onRefresh}>
          設計変更の差分を確認
        </Button>
      )}
    </div>
  );
}

function CaseForm({
  value,
  editable,
  busy,
  canAdvance,
  onSave,
  onDirty,
}: {
  value: TestCaseRead;
  editable: boolean;
  busy: boolean;
  canAdvance: boolean;
  onSave: (data: TestCaseUpdate, advance: boolean) => void;
  onDirty: () => void;
}) {
  const [status, setStatus] = useState(value.status);
  const [actual, setActual] = useState(value.actual_result ?? "");
  const [notes, setNotes] = useState(value.notes ?? "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!editable || busy) return;
        const submitter = (e.nativeEvent as SubmitEvent).submitter;
        onSave(
          {
            version: value.version,
            status,
            actual_result: actual,
            notes,
          },
          canAdvance && submitter?.getAttribute("value") === "next",
        );
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel>実行状態</FieldLabel>
          <CaseStatusSelect
            label="実行状態"
            disabled={!editable || busy}
            value={status}
            onChange={(next) => {
              setStatus(next);
              onDirty();
            }}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="case-actual">実際の結果</FieldLabel>
          <textarea
            id="case-actual"
            className="min-h-24 rounded-md border p-2"
            disabled={!editable || busy}
            maxLength={20000}
            value={actual}
            onChange={(e) => {
              setActual(e.target.value);
              onDirty();
            }}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="case-notes">ケースの備考</FieldLabel>
          <textarea
            id="case-notes"
            className="min-h-20 rounded-md border p-2"
            disabled={!editable || busy}
            maxLength={20000}
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              onDirty();
            }}
          />
        </Field>
        <div className="sticky bottom-0 z-10 flex flex-wrap justify-end gap-2 border-t bg-background py-2">
          <Button
            type="submit"
            variant={canAdvance ? "outline" : "default"}
            disabled={!editable || busy}
          >
            結果を保存
          </Button>
          {canAdvance && (
            <Button type="submit" value="next" disabled={!editable || busy}>
              保存して次へ
            </Button>
          )}
        </div>
      </FieldGroup>
    </form>
  );
}

function useCaseSources(projectId: number, designId: number, version: number) {
  const query = useQuery({
    queryKey: ["test-design-cases", projectId, designId, version],
    queryFn: () => listCases(projectId, designId),
    retry: false,
  });
  const issueLinks = useQuery({
    queryKey: ["design-issues", projectId, designId],
    queryFn: () => listDesignIssues(projectId, designId),
    retry: false,
  });
  const currentDesign = useQuery({
    queryKey: ["test-design-current", projectId, designId],
    queryFn: () => readDesign(projectId, designId),
    retry: false,
  });

  return { query, issueLinks, currentDesign };
}

function CaseSourceStatus({
  c,
  blocked,
  openReview,
}: {
  c: TestCaseRead;
  blocked: boolean;
  openReview: (c: TestCaseRead) => Promise<void>;
}) {
  return (
    <>
      {!c.active || c.stale ? (
        <button
          type="button"
          className={
            c.stale
              ? "inline-flex items-center gap-1 rounded border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-2 py-1 text-xs text-[var(--status-warning-fg)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              : "rounded border px-2 py-1 text-xs hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          }
          title={
            !c.active
              ? "生成元が削除・無効になっています"
              : "元のテスト設計が変更されています。再確認してください"
          }
          disabled={blocked}
          onClick={() => {
            void openReview(c);
          }}
        >
          {c.stale ? (
            <>
              <TriangleAlertIcon className="size-3" aria-hidden="true" />
              影響あり
            </>
          ) : (
            "生成元なし"
          )}
        </button>
      ) : (
        "－"
      )}
    </>
  );
}
