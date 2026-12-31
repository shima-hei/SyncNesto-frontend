"use client";

import { estimatePage } from "@/features/tasks/lib/planning-view";
import Link from "next/link";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import { useListNavigation } from "@/hooks/use-list-navigation";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CornerDownRightIcon,
  PanelRightOpenIcon,
} from "lucide-react";
import { TaskPhaseCell } from "../shared/task-phase-cell";
import { PlanningAssigneeCell } from "../shared/planning-assignee-cell";
import type { TaskPlanningController } from "../../hooks/use-task-planning";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useEstimateWorksheet } from "../../hooks/use-estimate-worksheet";
import {
  EstimateStandardControls,
  EstimateTotals,
} from "./estimate-standard-controls";
import {
  sheetLabels,
  draftError,
  type SheetMethod,
  type SheetField,
} from "../../lib/estimate-worksheet";
import { getGanttTaskTree } from "../../lib/planning-phases";
import { DataPagination } from "@/components/shared/navigation/data-pagination";
import { GridToolbar } from "@/components/shared/grids/grid-toolbar";
import { GridColumnContextMenu } from "@/components/shared/grids/grid-column-context-menu";
import { GridColumnResizeHandle } from "@/components/shared/grids/grid-column-resize-handle";
import {
  OrderedGridColumnSettings,
  type OrderedGridColumnOption,
} from "@/components/shared/grids/ordered-grid-column-settings";
import { useGridColumnDrag } from "@/components/shared/grids/use-grid-column-drag";
import { useGridViewportWidth } from "@/hooks/use-grid-viewport-width";
import { useOrderedGridColumns } from "@/hooks/use-ordered-grid-columns";
import { useProjectViewPreference } from "@/hooks/use-project-view-preference";
import {
  clampGridColumnWidth,
  fitGridColumnWidths,
} from "@/lib/tables/grid-column-width";
import { cn } from "@/lib/utils";
import {
  useGridColumnPreferences,
  type GridColumns,
} from "@/hooks/use-grid-column-preferences";
import { GridPastePreview } from "@/components/shared/grids/grid-paste-preview";
import { MutationFeedback } from "@/components/shared/forms/mutation-feedback";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { TableCopyButton } from "@/components/shared/tables/table-copy-button";
import type { PhaseRead, TaskRead } from "@/lib/api/generated/model";
import {
  useGetEstimateWorksheetProjectsProjectIdEstimateWorksheetGet,
  useGetEstimateStandardProjectsProjectIdEstimateStandardGet,
} from "@/lib/api/generated/task-estimates/task-estimates";
import { useTaskUserMap } from "../../hooks/use-task-user-map";
import {
  effortMeasures,
  groupEffortTasks,
  isActiveEffort,
  phaseKey,
  sumMeasure,
  type Measure,
} from "../../lib/effort-workspace";
import { formatEstimateHours, taskPhaseLabel } from "../../lib/task-effort";
import {
  calculateEstimate,
  estimateMethodLabels,
} from "../../lib/task-estimate";
import { TaskStatusBadge } from "../shared/task-badges";
import { measureNote, measureValue, PhaseDot } from "./effort-controls";
import { EffortInlineCell, type EditableMinutes } from "./effort-inline-cell";
import { EstimatePanel } from "./task-estimate-panel";
import styles from "./effort-workspace.module.css";

const PAGE = 30;
const resultColumns = {
  estimated: { label: "見積工数", width: 96, required: true },
  planned: { label: "計画工数", width: 96 },
  actual: { label: "実績工数", width: 96 },
  remaining: { label: "残工数", width: 96 },
};
const contextColumns = {
  title: { label: "タスク", width: 232, required: true },
  phase: { label: "工程", width: 125 },
  assignee: { label: "担当", width: 148 },
  status: { label: "状態", width: 108 },
} as const;
type ContextColumn = keyof typeof contextColumns;
type EstimateColumn = ContextColumn | SheetField | Measure;
const inputColumns = Object.fromEntries(
  Object.entries(sheetLabels).map(([field, label]) => [
    field,
    { label, width: field === "referenceWork" ? 160 : 90, required: true },
  ]),
) as GridColumns<SheetField>;
const resultLabels = new Map(
  effortMeasures.map((measure) => [measure.key, measure]),
);

function isContextColumn(column: EstimateColumn): column is ContextColumn {
  return Object.hasOwn(contextColumns, column);
}

function isResultColumn(column: EstimateColumn): column is Measure {
  return Object.hasOwn(resultColumns, column);
}

export function mayLeaveEffortEditor() {
  if (document.querySelector('[data-effort-pending="true"]')) return false;
  return (
    !document.querySelector('[data-effort-dirty="true"]') ||
    window.confirm("未保存の入力を破棄して移動しますか？")
  );
}

export function TaskEstimateWorkbench({
  active,
  filters,
  view,
  setView,
  planning,
  projectId,
  canUpdate,
  canConfirm,
  phases,
  tasks,
  allTasks,
  currentId,
  linkedId,
  onSelect,
}: {
  active: boolean;
  filters: ReactNode;
  view: SheetMethod | "";
  setView: (method: SheetMethod | "") => void;
  planning: TaskPlanningController;
  projectId: number;
  canUpdate: boolean;
  canConfirm: boolean;
  phases: PhaseRead[];
  tasks: TaskRead[];
  allTasks: TaskRead[];
  currentId: number | null;
  linkedId: number | null;
  onSelect: (id: number | null) => void;
}) {
  const [requestedPage, setPage] = useUrlFilterState<number | null>(
    "estimatePage",
    null,
  );
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [editing, setEditing] = useState<{
    task: TaskRead;
    field: EditableMinutes;
  } | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const saveWorksheet = useRef<HTMLButtonElement>(null);
  const { usersById, getTaskUserLabel } = useTaskUserMap(projectId);
  const groups = groupEffortTasks(tasks, phaseKey);
  const phaseByKey = new Map(phases.map((p) => [String(p.id), p]));
  const keys = Array.from(
    new Set([...phaseByKey.keys(), "shared", "unclassified", ...groups.keys()]),
  ).filter((key) => groups.has(key));
  const ordered = keys.flatMap((key) => {
    const members = groups.get(key) ?? [];
    const stack = getGanttTaskTree(members).reverse();
    const orderedTasks: TaskRead[] = [];
    while (stack.length) {
      const node = stack.pop()!;
      orderedTasks.push(node.task);
      for (let i = node.children.length - 1; i >= 0; i--)
        stack.push(node.children[i]);
    }
    if (orderedTasks.length !== members.length) {
      const known = new Set(orderedTasks.map((t) => t.id));
      orderedTasks.push(...members.filter((t) => !known.has(t.id)));
    }
    return orderedTasks;
  });
  const highlightedId = currentId ?? linkedId;
  const page = estimatePage(ordered, requestedPage, highlightedId, PAGE);
  const visible = ordered.slice((page - 1) * PAGE, page * PAGE);
  const pageGroups = groupEffortTasks(visible, phaseKey);
  const copied = visible.filter((task) => !collapsed.includes(phaseKey(task)));
  const ids = visible.map((t) => t.id);
  const { worksheet, standard } = useEstimateData(projectId, ids, active);
  const table = useRef<HTMLTableElement>(null);
  const hasLinkedRow = visible.some((task) => task.id === linkedId);
  const focusedEntry = useRef<number | null>(null);
  useEffect(() => {
    if (!linkedId) focusedEntry.current = null;
    if (
      !active ||
      !hasLinkedRow ||
      !linkedId ||
      focusedEntry.current === linkedId
    )
      return;
    const title = table.current?.querySelector<HTMLButtonElement>(
      `tr[data-task="${linkedId}"] [data-cell="title"]`,
    );
    if (title) {
      focusedEntry.current = linkedId;
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [active, hasLinkedRow, linkedId]);
  const resultLayout = useOrderedGridColumns<Measure>(
    projectId,
    "effort-worksheet-results",
    resultColumns,
    "estimated",
    null,
    { primaryFixed: false },
  );
  const visibleMeasures = resultLayout.visible.map((key) =>
    resultLabels.get(key)!,
  );
  const sheet = useEstimateWorksheet(
    table,
    projectId,
    view || standard.data?.method || "simple",
    visible.filter((t) => !collapsed.includes(phaseKey(t))),
    worksheet.data ?? [],
    canUpdate && active && !!standard.data && worksheet.isSuccess,
    currentId,
    visibleMeasures.map(({ key }) => key),
  );
  const method = sheet.method;
  const metadata = useGridColumnPreferences(
    projectId,
    "effort-worksheet-context",
    contextColumns,
    "",
    true,
  );
  const inputLayout = useGridColumnPreferences(
    projectId,
    `effort-worksheet-input-${method}`,
    inputColumns,
    "",
    true,
  );
  const [titleFixed, setTitleFixed] = useProjectViewPreference<boolean>(
    projectId,
    "effort-worksheet-title-fixed",
    true,
    true,
  );
  const { width: viewportWidth, measureRef: measureViewport } =
    useGridViewportWidth();
  const [preview, setPreview] = useState<{
    column: EstimateColumn;
    width: number;
  }>();
  const titleWidth =
    preview?.column === "title" ? preview.width : metadata.widths.title;
  const pinTitle = titleFixed && titleWidth <= viewportWidth - 120;
  const contextOption = (
    id: ContextColumn,
  ): OrderedGridColumnOption<EstimateColumn> => ({
    ...contextColumns[id],
    id,
    width: metadata.widths[id],
    visible: metadata.visible.includes(id),
    canMove: false,
    canFix: id === "title",
    fixed: id === "title" && titleFixed,
  });
  const leadingOptions = (["title", "phase", "assignee"] as const).map(
    contextOption,
  );
  const statusOption = contextOption("status");
  const entryOptions = (method === "simple" ? [] : sheet.fields).map((id) => ({
    ...inputColumns[id],
    id,
    width: inputLayout.widths[id],
    visible: true,
    canMove: false,
  }));
  const displayColumns = [
    ...leadingOptions,
    ...entryOptions,
    ...resultLayout.columns,
    statusOption,
  ];
  const displayed = displayColumns.filter((column) => column.visible);
  const widths = fitGridColumnWidths(
    Object.fromEntries(
      displayed.map(({ id, width }) => [
        id,
        preview?.column === id ? preview.width : width,
      ]),
    ) as Record<EstimateColumn, number>,
    displayed.map(({ id }) => id),
    ["title"],
    viewportWidth,
    (id) =>
      preview?.column === id ||
      (isContextColumn(id)
        ? metadata.hasWidth(id)
        : isResultColumn(id)
          ? resultLayout.hasWidth(id)
          : inputLayout.hasWidth(id)),
    (id) =>
      isContextColumn(id)
        ? contextColumns[id].width
        : isResultColumn(id)
          ? resultColumns[id].width
          : inputColumns[id].width,
  );
  const widthOf = ({ id }: OrderedGridColumnOption<EstimateColumn>) =>
    widths[id];
  const totalWidth = displayed.reduce(
    (sum, column) => sum + widthOf(column),
    0,
  );
  const spanBeforeResults =
    leadingOptions.filter((column) => column.visible).length -
    1 +
    entryOptions.length;
  function updateWidth(column: EstimateColumn, width: number) {
    if (isContextColumn(column)) metadata.onWidth(column, width);
    else if (isResultColumn(column)) resultLayout.onWidth(column, width);
    else inputLayout.onWidth(column, width);
  }
  const columnSettings = {
    columns: displayColumns,
    widthLimited: viewportWidth > 0 && titleFixed && !pinTitle,
    onWidth: updateWidth,
    onFixed(id: EstimateColumn, fixed: boolean) {
      if (id === "title") setTitleFixed(fixed);
    },
    onVisibility(id: EstimateColumn, visible: boolean) {
      sheet.clearSelection();
      if (isContextColumn(id)) metadata.onVisibility(id, visible);
      else if (isResultColumn(id)) resultLayout.onVisibility(id, visible);
    },
    onMove(id: EstimateColumn, direction: -1 | 1) {
      if (!isResultColumn(id)) return;
      sheet.clearSelection();
      resultLayout.onMove(id, direction);
    },
    reset() {
      sheet.clearSelection();
      metadata.reset();
      inputLayout.reset();
      resultLayout.reset();
      setTitleFixed(true);
    },
  };
  const drag = useGridColumnDrag<EstimateColumn>((from, to) => {
    if (!isResultColumn(from) || !isResultColumn(to)) return;
    sheet.clearSelection();
    resultLayout.moveColumn(from, to);
  });
  const { withReturn } = useListNavigation(
    "/projects/joined/" + projectId + "/planning",
  );
  const current = allTasks.find((t) => t.id === currentId);

  const restore = () =>
    requestAnimationFrame(() =>
      (trigger.current?.isConnected
        ? trigger.current
        : table.current?.parentElement
      )?.focus({ preventScroll: true }),
    );
  const requestedCell = useRef<{ id: number; field: EditableMinutes } | null>(
    null,
  );
  const nextCell = useRef<{ id: number; field: string } | null>(null);
  const editCell = (task: TaskRead, field: EditableMinutes, label: string) => (
    <EffortInlineCell
      key={task.id + field}
      task={task}
      field={field}
      label={label}
      onTab={(backwards) => {
        const cells = Array.from(
          table.current?.querySelectorAll<HTMLElement>(
            "[data-cell]:not([data-cell=title]), input[data-effort-dirty]",
          ) ?? [],
        );
        const index = cells.indexOf(document.activeElement as HTMLElement);
        const next = cells[index + (backwards ? -1 : 1)];
        if (!next?.dataset.cell) return false;
        nextCell.current = {
          id: Number(next.closest("tr")?.dataset.task),
          field: next.dataset.cell,
        };
        return true;
      }}
      onClose={(exit) => {
        const destination =
          exit === "next" || exit === "previous" ? nextCell.current : null;
        nextCell.current = null;
        const requested = requestedCell.current;
        requestedCell.current = null;
        setEditing(null);
        if (exit === "blur") {
          if (requested)
            requestAnimationFrame(() =>
              table.current
                ?.querySelector<HTMLButtonElement>(
                  `tr[data-task="${requested.id}"] [data-cell="${requested.field}"]`,
                )
                ?.click(),
            );
          return;
        }
        requestAnimationFrame(() => {
          const target = table.current?.querySelector<HTMLButtonElement>(
            `tr[data-task="${destination?.id ?? task.id}"] [data-cell="${destination?.field ?? field}"]`,
          );
          const fallback = table.current?.querySelector<HTMLButtonElement>(
            `tr[data-task] [data-cell="${field}"]`,
          );
          (target ?? fallback ?? table.current?.parentElement)?.focus();
          if (
            destination &&
            destination.field.endsWith("_minutes") &&
            !target?.disabled
          )
            target?.click();
        });
      }}
    />
  );
  const select = (task: TaskRead, button: HTMLButtonElement) => {
    if (sheet.drafts[task.id] || sheet.pending) return;
    if (
      document.querySelector('aside [data-effort-dirty="true"]') &&
      !mayLeaveEffortEditor()
    )
      return;
    setPage(page === 1 ? null : page);
    trigger.current = button;
    onSelect(task.id);
  };
  return (
    <section
      aria-label="工数見積"
      className={styles.workspace + " space-y-2"}
      data-effort-dirty={sheet.count > 0}
      data-effort-pending={sheet.pending}
    >
      {active && linkedId && !allTasks.some((task) => task.id === linkedId) && (
        <p role="status">指定のタスクを取得できませんでした。</p>
      )}
      {standard.isError && (
        <DataLoadError
          error={standard.error}
          resourceName="案件の標準見積方式"
          isRetrying={standard.isFetching}
          onRetry={() => void standard.refetch()}
        />
      )}
      {standard.data && (
        <EstimateStandardControls
          projectId={projectId}
          standard={standard.data}
          mode={method}
          view={view}
          changeView={setView}
          locked={!!sheet.count || sheet.pending}
          canManage={canConfirm}
          allTasks={allTasks}
        />
      )}
      <EstimateConversionDialog sheet={sheet} />
      <GridPastePreview
        title="見積の貼り付けを確認"
        description="一覧の未保存の入力に反映します。「変更を保存」で確定します。"
        rows={sheet.pastePreview?.changes.map(
          ({ cell, title, previous, value }) => ({
            key: `${cell.id}:${cell.field}`,
            label: `${title} · ${sheetLabels[cell.field]}`,
            before: previous,
            after: value,
          }),
        )}
        applyLabel="未保存の入力に反映"
        onClose={sheet.cancelPaste}
        onApply={sheet.confirmPaste}
      />
      <EstimateTotals tasks={tasks} />
      {worksheet.isError && (
        <DataLoadError
          error={worksheet.error}
          resourceName="見積の入力値"
          isRetrying={worksheet.isFetching}
          onRetry={() => void worksheet.refetch()}
        />
      )}
      <GridToolbar>
        {filters}
        <div className="flex flex-wrap items-center gap-1">
          <OrderedGridColumnSettings {...columnSettings} />
          <TableCopyButton
            count={copied.length}
            label="表示中の保存済み工数をコピー"
            getRows={() => [
              [
                "コード",
                "タスク名",
                "工程",
                ...visibleMeasures.map((measure) => `${measure.label}（分）`),
              ],
              ...copied.map((task) => [
                task.task_code,
                task.title,
                taskPhaseLabel(task),
                ...visibleMeasures.map(({ key }) => task[`${key}_minutes`]),
              ]),
            ]}
          />
          {(canUpdate || sheet.needsCheck) && (
            <>
              {sheet.canFill && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={sheet.fillDown}
                  disabled={sheet.pending}
                >
                  先頭行を範囲に適用
                </Button>
              )}
              {canUpdate && !!sheet.count && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={({ currentTarget }) =>
                    void sheet.discard(() => {
                      if (currentTarget === document.activeElement) {
                        saveWorksheet.current?.focus();
                      }
                    })
                  }
                  disabled={!sheet.canDiscard}
                >
                  変更を破棄
                </Button>
              )}
              <Button
                ref={saveWorksheet}
                size="sm"
                aria-disabled={
                  (sheet.needsCheck ? sheet.checking : !sheet.canSave) ||
                  undefined
                }
                tabIndex={sheet.count ? undefined : -1}
                className="aria-disabled:opacity-50"
                onClick={() =>
                  void (sheet.needsCheck ? sheet.checkSave() : sheet.save())
                }
                onKeyDown={(event) => {
                  if (
                    event.repeat &&
                    (event.key === "Enter" || event.key === " ")
                  )
                    event.preventDefault();
                }}
              >
                {sheet.needsCheck
                  ? sheet.checking
                    ? "確認中…"
                    : "保存結果を確認"
                  : `変更を保存${sheet.count ? ` (${sheet.count})` : ""}`}
              </Button>
            </>
          )}
        </div>
      </GridToolbar>
      <div className="text-xs text-muted-foreground [&>span]:max-w-full [&>span]:whitespace-normal">
        <MutationFeedback
          state={sheet.status}
          label={
            sheet.checking
              ? "保存結果を確認中…"
              : sheet.pending
                ? undefined
                : sheet.feedback ||
                  (sheet.needsCheck
                    ? "保存結果を確認してください。入力を保持しています。"
                    : sheet.count
                      ? `${sheet.count}件の変更を編集中`
                      : "保存済みの見積を表示")
          }
        />
      </div>
      <div className={styles.split}>
        <div className={styles.gridArea + " min-w-0"}>
          <GridColumnContextMenu
            {...columnSettings}
            viewport={{
              ref: measureViewport,
              style: {
                scrollPaddingInlineStart: pinTitle
                  ? widthOf(leadingOptions[0])
                  : 0,
              },
              className: styles.scroller,
              tabIndex: 0,
              role: "region",
              "aria-label": "見積表をスクロール",
            }}
          >
            <table
              {...sheet.pointer}
              className={styles.sheet + " " + styles.estimateSheet}
              style={{ width: totalWidth, minWidth: totalWidth }}
              ref={table}
              aria-label="タスクの見積一覧"
              onKeyDown={(event) => {
                if (
                  event.defaultPrevented ||
                  event.shiftKey ||
                  event.ctrlKey ||
                  event.altKey ||
                  event.metaKey ||
                  !event.key.startsWith("Arrow")
                )
                  return;
                const target = event.target;
                if (
                  !(target instanceof HTMLElement) ||
                  !target.matches(
                    "button[data-cell],input[data-sheet-id][readonly]",
                  )
                )
                  return;
                const row = target.closest("tr[data-task]");
                if (!row) return;
                const selector =
                  "button[data-cell]:not(:disabled), input[data-sheet-id]:not(:disabled)";
                const cells = Array.from(
                  row.querySelectorAll<HTMLElement>(selector),
                );
                const index = cells.indexOf(target);
                let next: HTMLElement | undefined;
                if (event.key === "ArrowLeft" || event.key === "ArrowRight")
                  next = cells[index + (event.key === "ArrowLeft" ? -1 : 1)];
                else {
                  const rows = Array.from(
                    event.currentTarget.querySelectorAll("tr[data-task]"),
                  );
                  const step = event.key === "ArrowUp" ? -1 : 1;
                  for (
                    let i = rows.indexOf(row) + step;
                    rows[i] && !next;
                    i += step
                  ) {
                    next = Array.from(
                      rows[i].querySelectorAll<HTMLElement>(selector),
                    ).find(
                      (el) =>
                        el.dataset.cell === target.dataset.cell &&
                        el.dataset.field === target.dataset.field,
                    );
                  }
                }
                if (next) {
                  event.preventDefault();
                  next.focus();
                }
              }}
              data-method={method}
            >
              <colgroup>
                {displayed.map((column) => (
                  <col key={column.id} style={{ width: widthOf(column) }} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  {displayed.map((column) => {
                    const { id, canMove } = column;
                    const hasEntry =
                      !isContextColumn(id) && !isResultColumn(id);
                    const label =
                      id === "estimated" && method !== "simple"
                        ? "算出見積"
                        : column.label;
                    return (
                      <th
                        scope="col"
                        data-grid-column-header={id}
                        key={id}
                        data-number={isContextColumn(id) ? undefined : ""}
                        className={cn(
                          id === "title" && pinTitle && styles.rowTitle,
                          hasEntry && styles.entryHead,
                        )}
                        {...(canMove ? drag.target(id) : {})}
                      >
                        <span
                          className={cn(
                            "block truncate",
                            canMove && "cursor-grab",
                          )}
                          {...(canMove ? drag.handle(id, label) : {})}
                        >
                          {label}
                        </span>
                        <GridColumnResizeHandle
                          label={label}
                          width={widthOf(column)}
                          onPreview={(width) =>
                            setPreview(
                              width === undefined
                                ? undefined
                                : { column: id, width },
                            )
                          }
                          onResize={(width) => updateWidth(id, width)}
                          clamp={clampGridColumnWidth}
                          autoSize
                        />
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {Array.from(pageGroups, ([key, items]) => {
                  const all = groups.get(key)!;
                  const closed = collapsed.includes(key);
                  return (
                    <Fragment key={key}>
                      <tr className={styles.group}>
                        <th
                          scope="row"
                          style={{ position: pinTitle ? "sticky" : "relative" }}
                        >
                          <button
                            className={styles.groupButton}
                            aria-expanded={!closed}
                            onClick={() =>
                              setCollapsed(
                                closed
                                  ? collapsed.filter((k) => k !== key)
                                  : [...collapsed, key],
                              )
                            }
                          >
                            {closed ? (
                              <ChevronRightIcon size={14} />
                            ) : (
                              <ChevronDownIcon size={14} />
                            )}
                            <PhaseDot phase={phaseByKey.get(key)} />
                            <span className="truncate">
                              {taskPhaseLabel(items[0])}
                            </span>{" "}
                            <small className="shrink-0 text-muted-foreground">
                              {all.length}件
                            </small>
                          </button>
                        </th>
                        {spanBeforeResults > 0 && (
                          <td
                            colSpan={spanBeforeResults}
                            className="text-xs text-muted-foreground"
                          >
                            工程小計
                          </td>
                        )}
                        {visibleMeasures.map((m) => {
                          const t = sumMeasure(all, m.key);
                          return (
                            <td key={m.key} data-number title={measureNote(t)}>
                              {measureValue(t)}
                              {t.entered > 0 &&
                                (t.missing > 0 || t.unreviewed > 0) && (
                                  <small> 小計</small>
                                )}
                            </td>
                          );
                        })}
                        {statusOption.visible && <td />}
                      </tr>
                      {!closed &&
                        items.map((task) => {
                          const assigneeId = Number(
                            planning.rows[task.id]?.values.assigneeId ??
                              task.assignee_id,
                          );
                          const base = sheet.byId.get(task.id),
                            draft = sheet.drafts[task.id];
                          const rollup = task.estimated_basis === "rollup";
                          const mismatch =
                            task.estimated_basis === "own" &&
                            !!base?.current.method &&
                            base.current.method !== method &&
                            !draft;
                          const ready = !!base && !!standard.data;
                          const error = draft ? draftError(draft.values) : null;
                          const trial =
                            draft && !error
                              ? calculateEstimate(draft.values).minutes
                              : null;
                          const entries =
                            ready &&
                            task.estimated_basis === "own" &&
                            !mismatch;
                          const exception = base?.current.method && (
                            <span className="flex items-center justify-end gap-1 text-xs">
                              <button
                                type="button"
                                className="truncate underline"
                                title="この方式の入力列を表示"
                                disabled={!!sheet.count}
                                onClick={() => setView(base.current.method!)}
                              >
                                {estimateMethodLabels[base.current.method]}
                              </button>
                              {canUpdate && (
                                <button
                                  type="button"
                                  className="shrink-0 underline"
                                  aria-label={task.title + "を表示方式で再見積"}
                                  onClick={() => sheet.convert(task)}
                                >
                                  再見積
                                </button>
                              )}
                            </span>
                          );
                          return (
                            <tr
                              key={task.id}
                              data-task={task.id}
                              data-selected={highlightedId === task.id}
                            >
                              <th
                                scope="row"
                                className={cn(pinTitle && styles.rowTitle)}
                              >
                                <div className="flex min-w-0 items-center gap-1 text-left">
                                  {task.parent_task_id && (
                                    <CornerDownRightIcon
                                      aria-label="子タスク"
                                      size={13}
                                      className="shrink-0 text-muted-foreground"
                                    />
                                  )}
                                  <Link
                                    href={withReturn(
                                      "/projects/joined/" +
                                        projectId +
                                        "/tasks/" +
                                        task.id,
                                    )}
                                    prefetch={false}
                                    onNavigate={(event) => {
                                      if (!mayLeaveEffortEditor())
                                        event.preventDefault();
                                    }}
                                    title={
                                      task.parent_summary
                                        ? task.parent_summary.title +
                                          " › " +
                                          task.title
                                        : task.title
                                    }
                                    className="min-w-0 truncate rounded-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                                  >
                                    {task.title}
                                  </Link>
                                  <Button
                                    type="button"
                                    data-cell="title"
                                    size="icon-xs"
                                    variant="ghost"
                                    className="ml-auto shrink-0"
                                    aria-label={
                                      task.title.trim() + "の見積を表示"
                                    }
                                    title="見積を表示"
                                    aria-expanded={currentId === task.id}
                                    disabled={!!draft || sheet.pending}
                                    onClick={(event) =>
                                      select(task, event.currentTarget)
                                    }
                                  >
                                    <PanelRightOpenIcon />
                                  </Button>
                                </div>
                              </th>
                              {metadata.visible.includes("phase") && (
                                <td>
                                  <TaskPhaseCell
                                    task={task}
                                    phases={phases}
                                    editable={
                                      canUpdate && !planning.pendingDraft
                                    }
                                  />
                                </td>
                              )}
                              {metadata.visible.includes("assignee") && (
                                <td>
                                  <PlanningAssigneeCell
                                    task={task}
                                    planning={planning}
                                    editable={canUpdate}
                                    name={getTaskUserLabel(assigneeId)}
                                    avatarUrl={
                                      assigneeId
                                        ? usersById.get(assigneeId)?.avatar_url
                                        : undefined
                                    }
                                  />
                                </td>
                              )}
                              {method !== "simple" &&
                                (entries ? (
                                  sheet.fields.map((field) => (
                                    <td
                                      key={field}
                                      className={styles.entryCell}
                                      data-number
                                    >
                                      {sheet.input(task, field)}
                                    </td>
                                  ))
                                ) : (
                                  <td
                                    colSpan={sheet.fields.length}
                                    className="text-right text-xs text-muted-foreground"
                                  >
                                    {mismatch
                                      ? exception
                                      : rollup
                                        ? "子の集計"
                                        : ready
                                          ? "未確認"
                                          : "—"}
                                  </td>
                                ))}
                              {visibleMeasures.map((m) => {
                                const field = `${m.key}_minutes` as const;
                                const value = task[field],
                                  excluded =
                                    m.key === "remaining" &&
                                    !isActiveEffort(task);
                                const basis =
                                  m.key === "estimated" || m.key === "actual"
                                    ? task[`${m.key}_basis`]
                                    : "own";
                                const displayValue = excluded
                                  ? "対象外"
                                  : basis === "rollup"
                                    ? "子の集計"
                                    : basis !== "own"
                                      ? value == null
                                        ? "未確認"
                                        : formatEstimateHours(value) +
                                          "（未確認）"
                                      : value == null
                                        ? "未入力"
                                        : formatEstimateHours(value);
                                if (m.key === "estimated") {
                                  if (method === "simple" && entries)
                                    return (
                                      <td
                                        key={field}
                                        data-number
                                        className={styles.entryCell}
                                      >
                                        {sheet.input(task, "hours")}
                                      </td>
                                    );
                                  return (
                                    <td
                                      key={field}
                                      {...sheet.result(
                                        task.id,
                                        method === "simple"
                                          ? "hours"
                                          : "estimated",
                                        draft
                                          ? error
                                            ? "入力を確認"
                                            : formatEstimateHours(trial)
                                          : displayValue,
                                      )}
                                      data-number
                                      className={styles.resultCell}
                                      title={error ?? undefined}
                                    >
                                      {draft ? (
                                        error ? (
                                          <span
                                            className="text-xs"
                                            aria-label={error}
                                          >
                                            入力を確認
                                          </span>
                                        ) : (
                                          formatEstimateHours(trial)
                                        )
                                      ) : (
                                        displayValue
                                      )}
                                      {method === "simple" &&
                                        mismatch &&
                                        exception}
                                    </td>
                                  );
                                }
                                const editable =
                                  canUpdate &&
                                  !excluded &&
                                  !draft &&
                                  !sheet.pending &&
                                  (field === "planned_minutes" ||
                                    field === "remaining_minutes");
                                return (
                                  <td
                                    key={field}
                                    {...sheet.result(
                                      task.id,
                                      m.key,
                                      displayValue,
                                    )}
                                    data-number
                                  >
                                    {editing?.task.id === task.id &&
                                    editing.field === field ? (
                                      editCell(
                                        editing.task,
                                        editing.field,
                                        m.label,
                                      )
                                    ) : editable ? (
                                      <button
                                        data-cell={field}
                                        className={styles.cell}
                                        aria-label={`${task.title}の${m.label}を編集`}
                                        onClick={() => {
                                          if (editing) {
                                            requestedCell.current = {
                                              id: task.id,
                                              field: field as EditableMinutes,
                                            };
                                            return;
                                          }
                                          setEditing({
                                            task,
                                            field: field as EditableMinutes,
                                          });
                                        }}
                                      >
                                        {value == null ? (
                                          <span className="text-xs text-muted-foreground">
                                            未入力
                                          </span>
                                        ) : (
                                          formatEstimateHours(value)
                                        )}
                                      </button>
                                    ) : (
                                      <span>{displayValue}</span>
                                    )}
                                  </td>
                                );
                              })}
                              {statusOption.visible && (
                                <td>
                                  <TaskStatusBadge status={task.status} />
                                </td>
                              )}
                            </tr>
                          );
                        })}
                    </Fragment>
                  );
                })}
                {!tasks.length && (
                  <tr>
                    <td colSpan={displayed.length}>
                      条件に一致するタスクはありません。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </GridColumnContextMenu>
          <div className="flex flex-wrap justify-between gap-2 px-1 py-2 text-xs text-muted-foreground">
            <span>{tasks.length}件</span>
            <span>
              Enter 確定・編集 ／ Tab 次の入力 ／ Esc セルを取消 ／
              Shift＋クリック 範囲選択 ／ コピー・貼り付け
            </span>
          </div>
          {ordered.length > PAGE && (
            <DataPagination
              page={page}
              pageSize={PAGE}
              total={ordered.length}
              currentCount={visible.length}
              onPageChange={(p) => {
                if (!editing)
                  setPage(p === 1 && !linkedId && !currentId ? null : p);
              }}
            />
          )}
        </div>
        {current && (
          <EstimatePanel
            active={active}
            key={current.id}
            projectId={projectId}
            task={current}
            canUpdate={canUpdate && !sheet.drafts[current.id]}
            canConfirm={
              canConfirm && !sheet.drafts[current.id] && !sheet.pending
            }
            onClose={() => {
              if (
                !document.querySelector('aside [data-effort-dirty="true"]') ||
                mayLeaveEffortEditor()
              ) {
                onSelect(null);
                restore();
              }
            }}
          />
        )}
      </div>
    </section>
  );
}

function useEstimateData(projectId: number, ids: number[], active: boolean) {
  const worksheet =
    useGetEstimateWorksheetProjectsProjectIdEstimateWorksheetGet(
      projectId,
      { task_ids: ids },
      { query: { enabled: active && !!ids.length, retry: false } },
    );
  const standard = useGetEstimateStandardProjectsProjectIdEstimateStandardGet(
    projectId,
    { query: { enabled: active, retry: false } },
  );

  return { worksheet, standard };
}

function EstimateConversionDialog({
  sheet,
}: {
  sheet: ReturnType<typeof useEstimateWorksheet>;
}) {
  return (
    <Dialog
      open={!!sheet.conversion}
      onOpenChange={(open) => {
        if (!open) sheet.cancelConversion();
      }}
    >
      {sheet.conversion && (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>表示方式で再見積</DialogTitle>
            <DialogDescription>
              {sheet.conversion.title} の入力方式を変更します。
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border p-3 text-sm">
            <div>
              保存済み　
              {estimateMethodLabels[sheet.conversion.base.current.method!]}　
              {formatEstimateHours(sheet.conversion.base.current.minutes)}
            </div>
            <div>
              再見積　{estimateMethodLabels[sheet.conversion.values.method]}
            </div>
          </div>
          <p className="text-sm">
            {sheet.conversion.values.optimistic
              ? "記録済みの3点を引き継ぎ、選択方式で試算します。"
              : "この方式で使用する値を一覧に入力してください。"}
            「変更を保存」で新しい改訂を追加します。過去の改訂・基準見積・計画は保持されます。
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={sheet.cancelConversion}>
              キャンセル
            </Button>
            <Button onClick={sheet.confirmConversion}>一覧で再入力</Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
