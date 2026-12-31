"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { useUrlFilterState } from "@/hooks/use-url-filter-state";
import { useListSearchInput } from "@/hooks/use-list-search-input";
import { usePlanningTaskLink } from "../../hooks/use-planning-task-link";

import { LoadingState } from "@/components/shared/feedback/loading-state";
import { DataLoadError } from "@/components/shared/feedback/data-load-error";
import { GridColumnContextMenu } from "@/components/shared/grids/grid-column-context-menu";
import { GridColumnResizeHandle } from "@/components/shared/grids/grid-column-resize-handle";
import { OrderedGridColumnSettings } from "@/components/shared/grids/ordered-grid-column-settings";
import { useGridColumnDrag } from "@/components/shared/grids/use-grid-column-drag";
import { useGridViewportWidth } from "@/hooks/use-grid-viewport-width";
import { useOrderedGridColumns } from "@/hooks/use-ordered-grid-columns";
import { clampGridColumnWidth } from "@/lib/tables/grid-column-width";
import { cn } from "@/lib/utils";
import { useTableGrid } from "@/components/shared/grids/use-table-grid";
import { InspectorSheetContent } from "@/components/shared/detail/inspector-sheet-content";
import { TableCopyButton } from "@/components/shared/tables/table-copy-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { GanttResponse, TaskRead } from "@/lib/api/generated/model";

import { getGanttDependencyWarnings } from "../../lib/gantt-dependency-warnings";
import { TaskParentSelectField } from "../forms/task-parent-select-field";
import { TaskDependenciesSection } from "../sections/task-dependencies-section";
import { GanttAssumptions } from "./gantt-assumptions";

const dependencyColumns = {
  source: { label: "依存元", width: 208, required: true },
  target: { label: "影響タスク", width: 208, required: true },
  start: { label: "予定開始", width: 116 },
  lag: { label: "ラグ", width: 86 },
  status: { label: "状態", width: 176 },
} as const;
const actionsWidth = 202;

const taskLabel = (task: TaskRead) =>
  [task.task_code, task.title].filter(Boolean).join(" ");

export function GanttDependenciesView({
  projectId,
  gantt,
  isLoading,
  hasError,
  onRetry,
  canUpdate,
  onLocate,
}: {
  projectId: number;
  gantt: GanttResponse | null;
  isLoading: boolean;
  hasError: boolean;
  onRetry: () => void;
  canUpdate: boolean;
  onLocate: (taskId: number) => void;
}) {
  const [search, setSearch] = useUrlFilterState("dependencySearch", "");
  const [filter, setFilter] = useListSearchInput(search);
  const [warningFilter, setWarningFilter] = useUrlFilterState(
    "dependencyWarnings",
    "",
  );
  const [warningInput, setWarningInput] = useListSearchInput(warningFilter);
  const warningsOnly = warningInput === "1";
  const [selectedTask, selectTask] = useState("");
  const internal = useAuth().user?.user_type === "internal";
  const tasks = new Map(gantt?.tasks.map((task) => [task.id, task]));
  const dependencies = gantt?.dependencies ?? [];
  const warnings = getGanttDependencyWarnings(tasks.values(), dependencies);
  const query = filter.trim().toLocaleLowerCase();
  const rows = dependencies.flatMap((edge) => {
    const from = tasks.get(edge.predecessor_task_id);
    const to = tasks.get(edge.successor_task_id);
    if (!from || !to) return [];
    const warning = warnings.get(to.id)?.find((item) => item.id === edge.id);
    const text = [from.task_code, from.title, to.task_code, to.title]
      .join(" ")
      .toLocaleLowerCase();
    if ((warningsOnly && !warning) || (query && !text.includes(query)))
      return [];
    return [
      {
        edge,
        from,
        to,
        warning,
        values: {
          source: taskLabel(from),
          target: taskLabel(to),
          start: to.start_date ?? "未設定",
          lag: `${edge.lag_days ?? 0}日`,
          status: warning
            ? `開始は ${warning.earliestStart} 以降`
            : "終了→開始",
        },
      },
    ];
  });
  const rowIds = rows.map(({ edge }) => edge.id);
  const values = new Map(rows.map(({ edge, values }) => [edge.id, values]));
  const {
    width: viewportWidth,
    elementRef,
    measureRef,
  } = useGridViewportWidth();
  const layout = useOrderedGridColumns<keyof typeof dependencyColumns>(
    projectId,
    "planning-dependencies-columns",
    dependencyColumns,
    "source",
    "target",
    {
      fill: { available: viewportWidth - actionsWidth, candidates: ["target"] },
    },
  );
  const drag = useGridColumnDrag(layout.moveColumn);
  const taskLink = usePlanningTaskLink(
    projectId,
    elementRef,
    "dependencies",
    !!gantt && !isLoading && !hasError,
  );
  const grid = useTableGrid({
    regionRef: elementRef,
    rows: rowIds,
    columns: layout.visible,
    value: ({ id, column }) => values.get(id)?.[column],
    scope: JSON.stringify([
      projectId,
      query,
      warningsOnly,
      rowIds,
      layout.visible,
    ]),
  });
  const fixed = new Map<keyof typeof dependencyColumns, number>();
  let fixedWidth = 0;
  const pinned = layout.columns.filter(
    (column) => column.visible && column.fixed,
  );
  for (const column of pinned) {
    const width = layout.widths[column.id];
    if (fixedWidth + width > viewportWidth - 120) break;
    fixed.set(column.id, fixedWidth);
    fixedWidth += width;
  }
  if (hasError)
    return <DataLoadError resourceName="依存関係" onRetry={onRetry} />;
  if (isLoading || !gantt)
    return <LoadingState message="依存関係を取得しています。" />;

  return (
    <section className="space-y-2" aria-label="前提・依存">
      {internal && (
        <GanttAssumptions
          projectId={projectId}
          tasks={gantt.tasks}
          canUpdate={canUpdate}
          onLocate={onLocate}
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold">タスク間の依存</h2>
        <Input
          type="search"
          maxLength={200}
          value={filter}
          onCompositionEnd={(event) => {
            setFilter(event.currentTarget.value);
            setSearch(event.currentTarget.value);
          }}
          onChange={(event) => {
            setFilter(event.target.value);
            if (!(event.nativeEvent as InputEvent).isComposing)
              setSearch(event.target.value);
          }}
          aria-label="依存するタスクを検索"
          placeholder="タスク名・コードを検索"
          className="h-8 w-56"
        />
        <label className="flex items-center gap-1.5 text-xs">
          <input
            type="checkbox"
            checked={warningsOnly}
            onChange={(event) => {
              const value = event.target.checked ? "1" : "";
              setWarningInput(value);
              setWarningFilter(value);
            }}
          />
          予定の警告のみ
        </label>
        <OrderedGridColumnSettings
          {...layout}
          widthLimited={viewportWidth > 0 && fixed.size < pinned.length}
        />
        <TableCopyButton
          count={rows.length}
          label="表示中の依存関係をコピー"
          getRows={() => [
            layout.visible.map((column) => dependencyColumns[column].label),
            ...rows.map(({ values }) =>
              layout.visible.map((column) => values[column]),
            ),
          ]}
        />
        {canUpdate && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="ml-auto"
            onClick={() => selectTask("pick")}
          >
            依存関係を編集
          </Button>
        )}
      </div>
      <GridColumnContextMenu
        {...layout}
        viewport={{
          ...grid.viewport,
          ref: measureRef,
          style: { scrollPaddingInlineStart: fixedWidth },
          className:
            "overflow-x-auto rounded-md border [&_[data-grid-selected=true]]:bg-accent [&_[data-grid-column]:focus-visible]:outline-ring [&_[data-grid-column]:focus-visible]:-outline-offset-2 [&_[data-grid-column]:focus-visible]:outline-2",
        }}
      >
        <table
          role="grid"
          aria-label="タスク間の依存の表"
          aria-readonly="true"
          className="table-fixed border-separate border-spacing-0 text-left text-sm"
          style={{
            width:
              actionsWidth +
              layout.visible.reduce((sum, id) => sum + layout.widths[id], 0),
          }}
        >
          <colgroup>
            {layout.visible.map((id) => (
              <col key={id} style={{ width: layout.widths[id] }} />
            ))}
            <col style={{ width: actionsWidth }} />
          </colgroup>
          <thead className="bg-muted text-xs text-foreground">
            <tr>
              {layout.columns
                .filter((column) => column.visible)
                .map(({ id, label, canMove }) => (
                  <th
                    key={id}
                    scope="col"
                    data-grid-column-header={id}
                    className={cn(
                      "relative px-3 py-2",
                      fixed.has(id) && "sticky z-10 bg-muted",
                    )}
                    style={{ insetInlineStart: fixed.get(id) }}
                    {...(canMove ? drag.target(id) : {})}
                  >
                    <span
                      className={cn("block truncate", canMove && "cursor-grab")}
                      {...(canMove ? drag.handle(id, label) : {})}
                    >
                      {label}
                    </span>
                    <GridColumnResizeHandle
                      label={label}
                      width={layout.widths[id]}
                      onPreview={(width) => layout.previewWidth(id, width)}
                      onResize={(width) => layout.onWidth(id, width)}
                      clamp={clampGridColumnWidth}
                      autoSize
                    />
                  </th>
                ))}
              <th scope="col" className="px-3 py-2">
                操作
              </th>
            </tr>
          </thead>
          <tbody className="[&_td]:border-b">
            {rows.map(({ edge, from, to, warning, values }) => (
              <tr key={edge.id}>
                {layout.visible.map((id) => (
                  <td
                    key={id}
                    {...grid.cell(edge.id, id)}
                    className={cn(
                      "wrap-anywhere px-3 py-2",
                      (id === "start" || id === "lag") && "tabular-nums",
                      id === "status" && warning && "text-destructive",
                      fixed.has(id) && "sticky z-1 bg-background",
                    )}
                    style={{ insetInlineStart: fixed.get(id) }}
                  >
                    {id === "source" || id === "target" ? (
                      <Link
                        {...taskLink(
                          id === "source" ? from.id : to.id,
                          `planning-dependency-${edge.id}-${id}`,
                        )}
                        className="scroll-mt-16 rounded-sm text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        {values[id]}
                      </Link>
                    ) : (
                      values[id]
                    )}
                  </td>
                ))}
                <td className="space-x-1 px-3 py-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onLocate(to.id)}
                  >
                    ガントで表示
                  </Button>
                  {canUpdate && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => selectTask(String(to.id))}
                    >
                      詳細・編集
                    </Button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={layout.visible.length + 1}
                  className="px-3 py-5 text-muted-foreground"
                >
                  {filter || warningsOnly
                    ? "条件に一致する依存関係はありません。"
                    : "依存関係はまだありません。"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </GridColumnContextMenu>
      <Sheet
        open={Boolean(selectedTask)}
        onOpenChange={(open) => {
          if (!open) selectTask("");
        }}
      >
        <InspectorSheetContent
          preference={`gantt-dependencies:${projectId}`}
          aria-describedby={undefined}
        >
          <SheetHeader>
            <SheetTitle>タスクの依存関係</SheetTitle>
          </SheetHeader>
          <div className="space-y-4 overflow-auto p-4">
            <TaskParentSelectField
              projectId={projectId}
              label="対象タスク"
              placeholder="対象タスクを選択"
              value={selectedTask === "pick" ? "" : selectedTask}
              onChange={(next) => selectTask(next || "pick")}
            />
            {selectedTask !== "pick" && tasks.has(Number(selectedTask)) && (
              <TaskDependenciesSection
                key={selectedTask}
                projectId={projectId}
                taskId={Number(selectedTask)}
                canUpdate={canUpdate}
              />
            )}
          </div>
        </InspectorSheetContent>
      </Sheet>
    </section>
  );
}
