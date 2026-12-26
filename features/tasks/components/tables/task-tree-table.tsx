"use client";

import {
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import Link from "next/link";
import type { useGridViewportWidth } from "@/hooks/use-grid-viewport-width";
import { useGridColumnDrag } from "@/components/shared/grids/use-grid-column-drag";
import { GridColumnContextMenu } from "@/components/shared/grids/grid-column-context-menu";
import type { OrderedGridColumnOption } from "@/components/shared/grids/ordered-grid-column-settings";
import { GridColumnResizeHandle } from "@/components/shared/grids/grid-column-resize-handle";
import { clampGridColumnWidth } from "@/lib/tables/grid-column-width";
import { guardCellComposition } from "@/lib/tables/cell-composition";
import { GridContextMenuItem } from "@/components/shared/grids/grid-context-menu";
import { GridCellContextMenu } from "@/components/shared/grids/grid-cell-context-menu";
import { GridPastePreview } from "@/components/shared/grids/grid-paste-preview";
import { useTaskListPaste } from "../../hooks/use-task-list-paste";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  EllipsisIcon,
  PencilIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TaskEditableSection } from "../forms/task-editable-section";
import { getTaskTypeLabel } from "../../constants/task-options";
import { taskGridValue } from "../../lib/task-grid-values";
import type { TaskEditSection } from "../../lib/task-mappers";
import {
  taskControlColumnWidth,
  taskGridColumnDefinitions,
  type TaskListColumn,
  type TaskGridColumn,
} from "../../lib/task-list-columns";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableCaption,
} from "@/components/ui/table";
import { TableEmptyRow } from "@/components/shared/tables/table-empty-row";
import { formatDate } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import { useTableGrid } from "@/components/shared/grids/use-table-grid";
import type { TaskTreeRow } from "../../lib/task-tree";
import { getTaskParentSummary } from "../../lib/task-list-scope";
import { useTaskUserMap } from "../../hooks/use-task-user-map";
import { useTaskTypes } from "../../hooks/use-task-types";
import { TaskAssignee } from "@/components/shared/display/task-assignee";
import { TaskPhaseCell } from "../shared/task-phase-cell";
import { getTaskPhaseOptions } from "../../lib/task-phase-options";
import { usePlanningPhases } from "../../hooks/use-planning-phases";
import {
  TaskPriorityBadge,
  TaskStatusBadge,
  TaskRequirementBadges,
  TaskTags,
} from "../shared/task-badges";

export type TaskColumnLayout = {
  viewport: ReturnType<typeof useGridViewportWidth>;
  columns: (OrderedGridColumnOption<TaskGridColumn> & { canMove: boolean })[];
  widths: Record<TaskGridColumn, number>;
  titleFixed: boolean;
  onWidth: (column: TaskGridColumn, width: number) => void;
  previewWidth: (column: TaskGridColumn, width?: number) => void;
  moveColumn: (column: TaskGridColumn, target: TaskGridColumn) => void;
  onFixed: (column: TaskGridColumn, fixed: boolean) => void;
  onVisibility: (column: TaskGridColumn, visible: boolean) => void;
  onMove: (column: TaskGridColumn, direction: -1 | 1) => void;
};

type Props = {
  projectId: number;
  rows: TaskTreeRow[];
  expanded: Set<number>;
  contextIds: number[];
  filtered: boolean;
  canUpdate: boolean;
  selectedIds: number[];
  activeId: number | null;
  columns: TaskListColumn[];
  columnLayout: TaskColumnLayout;
  standardDensity: boolean;
  sort?: string;
  createRow?: ReactNode;
  emptyMessage?: string;
  detailHref: (id: number) => string;
  onNavigate: (id: number) => void;
  onSelect: (id: number) => void;
  onToggle: (id: number) => void;
  onContext: (id: number) => void;
  onMore: (id: number) => void;
  onRetry: (id: number) => void;
  onCheck: (id: number, checked: boolean, range: boolean) => void;
  onCheckAll: (checked: boolean) => void;
};
export function TaskTreeTable({
  projectId,
  rows,
  expanded,
  contextIds,
  filtered,
  canUpdate,
  selectedIds,
  activeId,
  columns,
  columnLayout,
  standardDensity,
  sort,
  createRow,
  emptyMessage = "表示できるタスクがありません。",
  detailHref,
  onNavigate,
  onSelect,
  onToggle,
  onContext,
  onMore,
  onRetry,
  onCheck,
  onCheckAll,
}: Props) {
  const { widths, titleFixed, onWidth, previewWidth, moveColumn } =
    columnLayout;
  const codeSort =
    sort === "code_asc"
      ? "ascending"
      : sort === "code_desc"
        ? "descending"
        : undefined;
  const dueSort =
    sort === "due_date_asc"
      ? "ascending"
      : sort === "due_date_desc"
        ? "descending"
        : undefined;
  const orderDrag = useGridColumnDrag<TaskGridColumn>(moveColumn);
  const phases = usePlanningPhases(projectId);
  const { usersById, getTaskUserLabel } = useTaskUserMap(projectId);
  const taskTypes = useTaskTypes(projectId);
  const moreFocusRef = useRef<number | null>(null);
  const rangeToggle = useRef(false);
  useLayoutEffect(() => {
    const id = moreFocusRef.current;
    if (id === null || document.querySelector(`[data-tree-more="${id}"]`))
      return;
    if (document.activeElement === document.body) {
      const last = rows
        .filter((row) => row.kind === "task" && row.task.parent_task_id === id)
        .at(-1);
      if (last?.kind === "task")
        document
          .querySelector<HTMLButtonElement>(
            `[data-task-select="${last.task.id}"]`,
          )
          ?.focus({ preventScroll: true });
    }
    moreFocusRef.current = null;
  }, [rows]);
  const matches = rows.filter(
    (row): row is Extract<TaskTreeRow, { kind: "task" }> =>
      row.kind === "task" && row.source === "match",
  );
  const checkedCount = matches.filter((row) =>
    selectedIds.includes(row.task.id),
  ).length;
  const columnCount = 3 + Number(canUpdate) + columns.length;
  const tasksById = new Map(
    rows
      .filter(
        (row): row is Extract<TaskTreeRow, { kind: "task" }> =>
          row.kind === "task",
      )
      .map((row) => [row.task.id, row.task]),
  );
  const rowIds = [...tasksById.keys()];
  const displayed = columnLayout.columns.filter(
    (entry): entry is typeof entry & { id: Exclude<TaskGridColumn, "id"> } =>
      entry.id !== "id" && (entry.id === "title" || columns.includes(entry.id)),
  );
  const gridColumns = ["id", ...displayed.map(({ id }) => id)] as const;
  const gridScope = JSON.stringify([projectId, rowIds, gridColumns]);
  const editIds = new Set(matches.map((row) => row.task.id));
  const gridValue = ({
    id,
    column,
  }: {
    id: number;
    column: TaskGridColumn;
  }) => {
    const task = tasksById.get(id);
    return (
      task &&
      taskGridValue(
        task,
        column,
        getTaskUserLabel,
        (phaseId) => phases.data?.find((phase) => phase.id === phaseId)?.name,
      )
    );
  };
  const paste = useTaskListPaste({
    projectId,
    rows: rowIds,
    columns: gridColumns,
    scope: gridScope,
    getTask: (id) =>
      canUpdate && editIds.has(id) ? tasksById.get(id) : undefined,
    value: gridValue,
    assignees: [...usersById.values()].map(({ id, name }) => ({
      value: String(id),
      label: name,
    })),
    taskTypes: taskTypes.options(),
    phases: phases.isSuccess
      ? getTaskPhaseOptions(phases.data ?? [], "").filter(
          (option) => !option.disabled,
        )
      : [],
  });
  const {
    width: viewportWidth,
    elementRef: scrollRegion,
    measureRef: measureViewport,
  } = columnLayout.viewport;
  const grid = useTableGrid<TaskListColumn | "id" | "title">({
    regionRef: scrollRegion,
    rows: rowIds,
    columns: gridColumns,
    scope: gridScope,
    onPasteCells: canUpdate ? paste.prepare : undefined,
    value: gridValue,
  });
  const selectionWidth = canUpdate ? taskControlColumnWidth : 0;
  const titleOffset = selectionWidth + widths.id;
  const pinId = titleOffset <= viewportWidth - 120;
  const pinTitle =
    titleFixed && pinId && titleOffset + widths.title <= viewportWidth - 120;
  const pinnedIdClass = pinId && "sticky left-(--task-id-offset)";

  const pasteEditFor = (id: number, column: TaskGridColumn) => {
    const edit = paste.edit;
    if (edit?.address.id === id && edit.address.column === column)
      return {
        task: edit.task,
        values: edit.values,
        onClose: () => {
          paste.closeEdit();
          if (column === "phase") requestAnimationFrame(grid.restorePasteFocus);
        },
      };
  };
  function fitWidth(column: TaskGridColumn) {
    const label = taskGridColumnDefinitions[column].label;
    const lengths = rowIds.map(
      (id) => String(grid.clipboardText({ id, column }, false)).length,
    );
    return Math.max(
      column === "title" ? 160 : 72,
      column === "due" && rowIds.some((id) => tasksById.get(id)?.is_overdue)
        ? taskGridColumnDefinitions.due.width
        : 0,
      Math.max(label.length * 12, ...lengths.map((length) => length * 9)) +
        (column === "title" ? 64 : 30),
    );
  }
  function resize(column: TaskGridColumn, label: string) {
    return (
      <GridColumnResizeHandle
        label={label}
        width={widths[column]}
        clamp={(width) =>
          Math.max(column === "title" ? 160 : 72, clampGridColumnWidth(width))
        }
        onPreview={(width) => previewWidth(column, width)}
        onResize={(width) => onWidth(column, width)}
        autoSize={() => fitWidth(column)}
      />
    );
  }

  return (
    <>
      <GridPastePreview
        description={`${paste.preview?.changes.length ?? 0}件のタスクを更新する内容です。`}
        rows={paste.preview?.rows}
        pending={paste.pending}
        onClose={paste.close}
        restoreFocus={grid.restorePasteFocus}
        onApply={() => void paste.apply()}
        approveDisabled={
          !paste.preview?.changes.length ||
          Boolean(paste.preview.problems.length)
        }
        partialSave={
          paste.preview && paste.preview.changes.length > 1
            ? {
                unit: "タスク",
                accepted: paste.allowPartial,
                onChange: paste.setAllowPartial,
              }
            : undefined
        }
        options={
          paste.preview && (
            <div className="space-y-2 text-sm">
              <label className="flex flex-wrap items-center gap-x-2">
                空欄の扱い
                <select
                  className="min-h-8 rounded-md border bg-background px-2"
                  value={paste.blankMode}
                  onChange={(event) =>
                    paste.setBlankMode(
                      event.target.value === "clear" ? "clear" : "keep",
                    )
                  }
                  disabled={paste.pending}
                >
                  <option value="keep">変更しない</option>
                  <option value="clear">解除する</option>
                </select>
              </label>
              {paste.preview.problems.length > 0 && (
                <p role="status" className="text-(--status-danger-fg)">
                  {paste.preview.problems.length}件の入力を確認してください。
                  {paste.preview.problems.find((problem) =>
                    problem.endsWith("。"),
                  )}
                </p>
              )}
            </div>
          )
        }
      />
      {paste.status && (
        <p role="status" className="text-sm wrap-anywhere">
          {paste.status}
        </p>
      )}
      {paste.unconfirmed && (
        <Button
          size="sm"
          variant="outline"
          disabled={paste.pending}
          onClick={() => void paste.reconcile()}
        >
          保存結果を照合
        </Button>
      )}
      <GridCellContextMenu
        wrapGrid={(content) => (
          <GridColumnContextMenu {...columnLayout} autoSize={fitWidth}>
            {content}
          </GridColumnContextMenu>
        )}
        grid={grid}
        columnLabel={(key) => taskGridColumnDefinitions[key].label}
        beforeCopy={({ address }) => (
          <>
            <GridContextMenuItem onSelect={() => onNavigate(address.id)}>
              詳細を開く
            </GridContextMenuItem>
            <GridContextMenuItem asChild>
              <a href={detailHref(address.id)} target="_blank" rel="noopener">
                詳細を別のタブで開く
              </a>
            </GridContextMenuItem>
          </>
        )}
        afterCopy={({ address, cell }) => (
          <>
            {address.column === "title" &&
              editIds.has(address.id) &&
              canUpdate && (
                <GridContextMenuItem
                  afterClose
                  onSelect={() =>
                    cell
                      ?.querySelector<HTMLButtonElement>("[data-grid-edit]")
                      ?.click()
                  }
                >
                  タスク名を編集
                </GridContextMenuItem>
              )}
          </>
        )}
      >
        <div
          {...grid.viewport}
          ref={measureViewport}
          style={{
            scrollPaddingInlineStart: pinId
              ? titleOffset + (pinTitle ? widths.title : 0)
              : selectionWidth,
          }}
          role="region"
          aria-label="タスク表"
          tabIndex={0}
          className="@container/task-table min-w-0 overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring [&>[data-slot=table-container]]:overflow-visible [&_[data-grid-selected=true]]:bg-accent"
        >
          <Table
            className={cn(
              "table-fixed [&_th]:h-9",
              standardDensity ? "[&_tbody_td]:py-2.5" : "[&_tbody_td]:py-0.5",
            )}
            style={
              {
                width:
                  taskControlColumnWidth +
                  selectionWidth +
                  gridColumns.reduce((sum, id) => sum + widths[id], 0),
                "--task-id-offset": `${selectionWidth}px`,
                "--task-title-offset": `${titleOffset}px`,
              } as CSSProperties
            }
          >
            <colgroup>
              {canUpdate && <col style={{ width: selectionWidth }} />}
              {gridColumns.map((id) => (
                <col key={id} style={{ width: widths[id] }} />
              ))}
              <col style={{ width: taskControlColumnWidth }} />
            </colgroup>
            <TableCaption className="sr-only">
              タスク一覧。展開ボタンで子タスクを表示し、名称またはタスクIDで詳細を開きます。Shiftを押しながらチェックすると表示中の行を範囲選択できます。
            </TableCaption>
            <TableHeader>
              <TableRow>
                {canUpdate ? (
                  <TableHead
                    scope="col"
                    className="sticky left-0 z-20 bg-background px-0"
                  >
                    <Checkbox
                      className="mx-auto after:inset-x-[calc((100%-var(--task-id-offset))/2)]"
                      aria-label="表示中の一致タスクをまとめて選択"
                      checked={
                        matches.length > 0 && checkedCount === matches.length
                          ? true
                          : checkedCount > 0
                            ? "indeterminate"
                            : false
                      }
                      onCheckedChange={(value) => {
                        onCheckAll(value === true);
                      }}
                    />
                  </TableHead>
                ) : null}
                <TableHead
                  scope="col"
                  data-grid-column-header="id"
                  aria-sort={codeSort}
                  className={cn(
                    "bg-background whitespace-normal wrap-anywhere",
                    pinnedIdClass && `${pinnedIdClass} z-10`,
                  )}
                >
                  タスクID
                  {codeSort === "ascending" && (
                    <ArrowUpIcon className="ml-1 inline size-3.5" aria-hidden />
                  )}
                  {codeSort === "descending" && (
                    <ArrowDownIcon
                      className="ml-1 inline size-3.5"
                      aria-hidden
                    />
                  )}
                  {resize("id", "タスクID")}
                </TableHead>
                {displayed.map(({ id, canMove }) => {
                  const label = taskGridColumnDefinitions[id].label;
                  const direction =
                    id === "due"
                      ? dueSort
                      : id === "progress" && sort === "progress_desc"
                        ? "descending"
                        : undefined;
                  return (
                    <TableHead
                      scope="col"
                      key={id}
                      data-grid-column-header={id}
                      aria-sort={direction}
                      className={cn(
                        "relative whitespace-normal wrap-anywhere",
                        id === "title" &&
                          pinTitle &&
                          "sticky z-10 bg-background left-(--task-title-offset)",
                      )}
                      {...orderDrag.target(id)}
                    >
                      <span
                        className={cn(
                          canMove &&
                            "cursor-grab select-none active:cursor-grabbing",
                        )}
                        {...(canMove ? orderDrag.handle(id, label) : {})}
                      >
                        {label}
                        {direction === "ascending" && (
                          <ArrowUpIcon
                            className="ml-1 inline size-3.5"
                            aria-hidden
                          />
                        )}
                        {direction === "descending" && (
                          <ArrowDownIcon
                            className="ml-1 inline size-3.5"
                            aria-hidden
                          />
                        )}
                      </span>
                      {resize(id, label)}
                    </TableHead>
                  );
                })}
                <TableHead scope="col" className="px-0">
                  <span className="sr-only">操作</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {createRow && (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={columnCount}
                    className="p-0 whitespace-normal"
                  >
                    <div className="max-w-[100cqw]">{createRow}</div>
                  </TableCell>
                </TableRow>
              )}
              {!rows.length ? (
                <TableEmptyRow colSpan={columnCount} message={emptyMessage} />
              ) : (
                rows.map((row) => {
                  if (row.kind !== "task")
                    return (
                      <TableRow key={`branch-${row.parentId}`}>
                        <TableCell
                          colSpan={columnCount}
                          className="whitespace-normal"
                        >
                          <div
                            className="flex flex-wrap items-center gap-3"
                            style={{ paddingLeft: Math.min(row.depth, 6) * 16 }}
                          >
                            <span
                              role={row.kind === "error" ? "alert" : "status"}
                              className="text-xs text-muted-foreground"
                            >
                              {row.kind === "loading"
                                ? "子を読み込んでいます…"
                                : row.kind === "error"
                                  ? "子を取得できませんでした。表示中の内容を保持しています。"
                                  : `直属の子 ${row.shown} / ${row.total}件`}
                            </span>
                            <Button
                              variant="outline"
                              size="sm"
                              data-tree-more={row.parentId}
                              onFocus={() => {
                                moreFocusRef.current = row.parentId;
                              }}
                              aria-disabled={row.kind === "loading"}
                              onClick={() => {
                                if (row.kind === "error") onRetry(row.parentId);
                                else if (row.kind === "more")
                                  onMore(row.parentId);
                              }}
                            >
                              {row.kind === "loading"
                                ? "読み込み中…"
                                : row.kind === "error"
                                  ? "子の取得を再試行"
                                  : "次の子を表示"}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  const { task, source, depth } = row;
                  const parent = getTaskParentSummary(task, tasksById);
                  const editable = canUpdate && source === "match";
                  const edit = (
                    column: TaskGridColumn,
                    section: TaskEditSection,
                    label: string,
                    value: ReactNode,
                  ) =>
                    editable ? (
                      <TaskEditableSection
                        presentation="popover"
                        task={task}
                        section={section}
                        pasteEdit={pasteEditFor(task.id, column)}
                        label={label}
                        canUpdate
                      >
                        {value}
                      </TaskEditableSection>
                    ) : (
                      value
                    );
                  const cells: Record<TaskListColumn, ReactNode> = {
                    status: edit(
                      "status",
                      "status",
                      "ステータスを編集",
                      <TaskStatusBadge status={task.status} />,
                    ),
                    assignee: edit(
                      "assignee",
                      "assignee",
                      "担当者を編集",
                      <TaskAssignee
                        userId={task.assignee_id}
                        user={
                          task.assignee_id
                            ? usersById.get(task.assignee_id)
                            : undefined
                        }
                      />,
                    ),
                    due: (
                      <div className="flex flex-wrap items-center gap-x-1">
                        {edit(
                          "due",
                          "dueDate",
                          "終了予定日を編集",
                          formatDate(task.due_date),
                        )}
                        {task.is_overdue && (
                          <span className="text-xs text-warning">期限超過</span>
                        )}
                      </div>
                    ),
                    phase: pasteEditFor(task.id, "phase") ? (
                      edit(
                        "phase",
                        "phase",
                        "工程を編集",
                        <span className="block truncate">
                          {gridValue({ id: task.id, column: "phase" })}
                        </span>,
                      )
                    ) : (
                      <TaskPhaseCell
                        task={task}
                        quiet
                        phases={phases.data ?? []}
                        editable={editable && phases.isSuccess}
                      />
                    ),
                    priority: edit(
                      "priority",
                      "priority",
                      "優先度を編集",
                      <TaskPriorityBadge priority={task.priority} />,
                    ),
                    start: edit(
                      "start",
                      "startDate",
                      "開始日を編集",
                      formatDate(task.start_date),
                    ),
                    progress: edit(
                      "progress",
                      "progress",
                      "進捗率を編集",
                      `${task.progress_percent ?? 0}%`,
                    ),
                    type: edit(
                      "type",
                      "type",
                      "種別を編集",
                      getTaskTypeLabel(task.task_type, task.task_type_name),
                    ),
                    requirements: (
                      <TaskRequirementBadges requirements={task.requirements} />
                    ),
                    tags: <TaskTags tags={task.tags} />,
                  };
                  return (
                    <TableRow
                      key={task.id}
                      data-task-id={task.id}
                      data-task-source={source}
                      data-state={activeId === task.id ? "selected" : undefined}
                      className={cn(
                        "cursor-pointer",
                        source !== "match" && "bg-muted/30",
                      )}
                      onClick={(event) => {
                        const target = event.target;
                        if (
                          !(target instanceof Element) ||
                          !event.currentTarget.contains(target) ||
                          target.closest(
                            'button,a,input,select,textarea,label,[role="checkbox"],[role="combobox"],[role="menuitem"]',
                          ) ||
                          event.defaultPrevented ||
                          event.button !== 0 ||
                          event.altKey ||
                          event.ctrlKey ||
                          event.metaKey ||
                          event.shiftKey ||
                          window.getSelection()?.type === "Range"
                        )
                          return;
                        onNavigate(task.id);
                      }}
                    >
                      {canUpdate ? (
                        <TableCell className="sticky left-0 z-[2] bg-background px-0">
                          <Checkbox
                            className="mx-auto after:inset-x-[calc((100%-var(--task-id-offset))/2)]"
                            aria-label={`${task.title}を複数選択`}
                            disabled={source !== "match"}
                            checked={selectedIds.includes(task.id)}
                            onClick={(event) => {
                              rangeToggle.current = event.shiftKey;
                            }}
                            onKeyDown={(event) => {
                              if (
                                event.shiftKey &&
                                (event.key === " " || event.key === "Enter")
                              ) {
                                event.preventDefault();
                                onCheck(
                                  task.id,
                                  !selectedIds.includes(task.id),
                                  true,
                                );
                              }
                            }}
                            onCheckedChange={(value) => {
                              onCheck(
                                task.id,
                                value === true,
                                rangeToggle.current,
                              );
                              rangeToggle.current = false;
                            }}
                          />
                        </TableCell>
                      ) : null}
                      <TableCell
                        {...grid.cell(task.id, "id")}
                        className={cn(
                          pinnedIdClass &&
                            `${pinnedIdClass} z-[1] bg-background`,
                        )}
                      >
                        <Link
                          href={detailHref(task.id)}
                          className="block truncate rounded-sm font-mono text-xs underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                          data-task-select={task.id}
                          title={task.task_code ?? "未採番"}
                          aria-label={`${task.task_code ?? "未採番"} ${task.title}の詳細を開く`}
                          onNavigate={(event) => {
                            event.preventDefault();
                            onNavigate(task.id);
                          }}
                        >
                          {task.task_code ?? "未採番"}
                        </Link>
                      </TableCell>
                      {displayed.map(({ id: column }) =>
                        column === "title" ? (
                          <TableCell
                            key="title"
                            {...grid.cell(task.id, "title", {
                              editControl: "[data-grid-edit]",
                              activateControl: "a",
                            })}
                            className={cn(
                              "min-w-0 max-w-xl whitespace-normal",
                              pinTitle &&
                                "sticky z-[1] bg-background left-(--task-title-offset)",
                            )}
                          >
                            <div
                              className="flex min-w-0 items-center gap-1"
                              style={{ paddingLeft: Math.min(depth, 6) * 16 }}
                            >
                              {task.has_children ? (
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  data-tree-expand={task.id}
                                  aria-expanded={expanded.has(task.id)}
                                  aria-label={`${task.title}の子を${expanded.has(task.id) ? "折り畳む" : "展開する"}`}
                                  onClick={() => onToggle(task.id)}
                                >
                                  {expanded.has(task.id) ? (
                                    <ChevronDownIcon />
                                  ) : (
                                    <ChevronRightIcon />
                                  )}
                                </Button>
                              ) : (
                                <span
                                  className="w-7 shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                              <div
                                className="flex min-w-0 flex-1 items-center gap-1.5 [&>button:first-child]:min-w-0"
                                onKeyDown={(event) => {
                                  if (event.target instanceof HTMLInputElement)
                                    guardCellComposition(event);
                                }}
                              >
                                <Link
                                  href={detailHref(task.id)}
                                  className="min-w-0 truncate rounded-sm font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                                  title={task.title}
                                  onNavigate={(event) => {
                                    event.preventDefault();
                                    onNavigate(task.id);
                                  }}
                                >
                                  {task.title}
                                </Link>
                                {editable && (
                                  <TaskEditableSection
                                    presentation="popover"
                                    task={task}
                                    section="title"
                                    pasteEdit={pasteEditFor(task.id, "title")}
                                    label="タスク名を編集"
                                    canUpdate
                                  >
                                    <PencilIcon
                                      className="size-3.5 text-muted-foreground"
                                      aria-hidden
                                    />
                                  </TaskEditableSection>
                                )}
                                {depth > 6 && (
                                  <span className="shrink-0 text-xs text-muted-foreground">
                                    深さ{depth + 1}
                                  </span>
                                )}
                                {source !== "match" && (
                                  <span className="shrink-0 text-xs text-muted-foreground">
                                    {source === "outside"
                                      ? "検索条件外"
                                      : source === "other-match"
                                        ? "別ページの一致"
                                        : "親子の文脈"}
                                  </span>
                                )}
                                {filtered && task.parent_task_id ? (
                                  parent ? (
                                    <Link
                                      href={detailHref(parent.id)}
                                      className="max-w-28 truncate text-xs hover:underline"
                                      title={parent.title}
                                      onNavigate={(event) => {
                                        event.preventDefault();
                                        onNavigate(parent.id);
                                      }}
                                    >
                                      親：{parent.title}
                                    </Link>
                                  ) : (
                                    <span
                                      className="max-w-28 truncate text-xs text-muted-foreground"
                                      title="親の名称を確認できません"
                                    >
                                      親の名称を確認できません
                                    </span>
                                  )
                                ) : null}
                                {filtered && source === "match" ? (
                                  <Button
                                    variant="link"
                                    size="sm"
                                    className="h-7 shrink-0 px-1 text-xs"
                                    aria-label={`${task.title}の${contextIds.includes(task.id) ? "文脈を閉じる" : "親子を表示"}`}
                                    onClick={() => onContext(task.id)}
                                  >
                                    {contextIds.includes(task.id)
                                      ? "文脈を閉じる"
                                      : "親子を表示"}
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                          </TableCell>
                        ) : (
                          <TableCell
                            key={column}
                            {...grid.cell(task.id, column)}
                            className={cn(
                              "tabular-nums whitespace-normal wrap-anywhere",
                              "[&_[data-slot=badge]]:h-auto [&_[data-slot=badge]]:max-w-full [&_[data-slot=badge]]:px-[4px] [&_[data-slot=badge]]:text-center [&_[data-slot=badge]]:whitespace-normal",
                              column === "phase" && "[&>span]:max-w-full",
                            )}
                          >
                            {cells[column]}
                          </TableCell>
                        ),
                      )}
                      <TableCell className="px-0 text-center">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              size="icon-sm"
                              className="max-w-full"
                              variant="ghost"
                              data-task-quick-trigger={task.id}
                              aria-label={`${task.title}の操作`}
                            >
                              <EllipsisIcon />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() => onSelect(task.id)}
                            >
                              {canUpdate
                                ? "クイック編集（右ペイン）"
                                : "クイック表示（右ペイン）"}
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                              <Link
                                href={detailHref(task.id)}
                                onNavigate={(event) => {
                                  event.preventDefault();
                                  onNavigate(task.id);
                                }}
                              >
                                詳細を開く
                              </Link>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </GridCellContextMenu>
    </>
  );
}
