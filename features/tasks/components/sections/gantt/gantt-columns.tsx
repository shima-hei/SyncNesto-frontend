import { type TasksGanttSectionProps } from "./gantt-section-props";
import { type useGanttRows, type useGanttReveal } from "./gantt-hierarchy";
import { type useGanttDependencies } from "./gantt-relations";
import { type useGanttCalendar } from "./gantt-calendar";
import { type useGanttCreation } from "./gantt-creation";

import { type useGanttViewport } from "./gantt-window";
import { DragLayer } from "./gantt-drag-layer";
import { type useGanttEditing } from "./gantt-grid-editing";

import { useId, useMemo, useState, type CSSProperties } from "react";
import { EllipsisIcon } from "lucide-react";
import { useQueries } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { GridColumnSettings } from "@/components/shared/grids/grid-column-settings";
import { GridColumnResizeHandle } from "@/components/shared/grids/grid-column-resize-handle";
import { useGridColumnPreferences } from "@/hooks/use-grid-column-preferences";
import { useProjectViewPreference } from "@/hooks/use-project-view-preference";
import { getGetEstimateWorksheetProjectsProjectIdEstimateWorksheetGetQueryOptions } from "@/lib/api/generated/task-estimates/task-estimates";
import { toCalendarDate, toCalendarDateInput } from "@/lib/format/date";
import {
  GANTT_COLUMNS,
  ganttColumnDefinitions,
  type GanttColumn,
} from "../../gantt/gantt-planning-cells";
import { GanttTimelineHeader } from "../../gantt/gantt-timeline-grid";
import { cn } from "@/lib/utils";
import { GanttEffortOverview } from "../../gantt/gantt-effort-overview";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { GanttWorkbookDialog } from "../../gantt/gantt-workbook-dialog";
import { sheetFields, sheetLabels } from "../../../lib/estimate-worksheet";
import { ganttEffortLabel } from "../../../lib/gantt-display";

export function useGanttSheet(
  props: TasksGanttSectionProps,
  view: ReturnType<typeof useGanttViewport>,
  rows: ReturnType<typeof useGanttRows>,
) {
  const { projectId, estimateStandard, active = true } = props;
  const { viewportWidth, mountedLayouts } = view;
  const { gridRows } = rows;
  const [showParentOwn, setShowParentOwn] = useProjectViewPreference<boolean>(
    projectId,
    "gantt-parent-own",
    false,
  );
  const [showActual, setShowActual] = useProjectViewPreference<boolean>(
    projectId,
    "gantt-show-actual",
    false,
  );

  const sheetGrid = useId();
  const [savedSheetWidth, setSavedSheetWidth] =
    useProjectViewPreference<number>(projectId, "gantt-sheet-width", 0);
  const [sheetWidthPreview, setSheetWidthPreview] = useState<number>();

  const [legacyColumns] = useProjectViewPreference<string>(
    projectId,
    "gantt-columns",
    "",
  );
  const migratedColumns = useMemo(() => {
    if (!legacyColumns) return "";
    try {
      const old = JSON.parse(legacyColumns);
      if (!old || typeof old !== "object" || Array.isArray(old)) return "";
      return JSON.stringify({
        phase: ganttColumnDefinitions.phase.width,
        ...(old.status === "hidden" && { progress: "hidden" }),
        ...old,
      });
    } catch {
      return "";
    }
  }, [legacyColumns]);
  const columns = useGridColumnPreferences(
    projectId,
    "gantt-columns-v2",
    ganttColumnDefinitions,
    migratedColumns,
  );

  const methodFields =
    estimateStandard && estimateStandard !== "simple"
      ? sheetFields[estimateStandard]
      : [];
  const estimateWidth = Math.max(
    columns.widths.estimate,
    methodFields.length * 50 + 80,
  );
  const widthFor = (column: GanttColumn) =>
    column === "estimate"
      ? estimateWidth
      : column === "task"
        ? Math.max(180, columns.widths.task)
        : columns.widths[column];
  const totalColumnWidth = columns.visible.reduce(
    (width, column) => width + widthFor(column),
    0,
  );
  const clampSheetWidth = (width: number) =>
    Math.max(392, Math.min(Math.round(viewportWidth * 0.72), width));
  const sheetWidth = sheetWidthPreview ?? (savedSheetWidth || totalColumnWidth);
  const layoutWidth = clampSheetWidth(sheetWidth);
  const methodQueries = useQueries({
    queries:
      active && columns.visible.includes("estimate") && methodFields.length
        ? Array.from({ length: Math.ceil(gridRows.length / 100) }, (_, index) =>
            getGetEstimateWorksheetProjectsProjectIdEstimateWorksheetGetQueryOptions(
              projectId,
              { task_ids: gridRows.slice(index * 100, (index + 1) * 100) },
              { query: { retry: false } },
            ),
          )
        : [],
  });
  const estimateRows = new Map(
    methodQueries.flatMap((query) =>
      (query.data ?? []).map((item) => [item.task_id, item] as const),
    ),
  );
  const rowLayouts = mountedLayouts;
  const columnStyle = {
    "--gantt-columns": columns.visible
      .map((column) => {
        if (column === "selection") return "32px";
        if (column === "wbs") return "58px";
        if (column === "start" || column === "end")
          return `minmax(80px,${widthFor(column)}fr)`;
        return `minmax(${column === "task" ? 180 : 0}px,${widthFor(column)}fr)`;
      })
      .join(" "),
    "--gantt-column-width": `${sheetWidth}px`,
  } as CSSProperties;
  return {
    columns,
    showParentOwn,
    setShowParentOwn,
    showActual,
    setShowActual,
    methodFields,
    layoutWidth,
    clampSheetWidth,
    setSheetWidthPreview,
    setSavedSheetWidth,
    rowLayouts,
    estimateRows,
    columnStyle,
    sheetGrid,
  } as const;
}

export function renderGanttToolbar(
  props: TasksGanttSectionProps,
  sheet: ReturnType<typeof useGanttSheet>,
  calendar: ReturnType<typeof useGanttCalendar>,
  links: ReturnType<typeof useGanttDependencies>,
  rows: ReturnType<typeof useGanttRows>,
  reveal: ReturnType<typeof useGanttReveal>,
  view: ReturnType<typeof useGanttViewport>,
) {
  const {
    controls,
    effortUnit,
    setEffortUnit,
    canUpdate,
    planning,
    projectId,
    phases,
    canReorder = true,
  } = props;
  const {
    columns,
    showParentOwn,
    setShowParentOwn,
    showActual,
    setShowActual,
  } = sheet;
  const { internal, setCalendarTarget, eventsQuery } = calendar;
  const { range } = links;
  const { gridRows, groups } = rows;
  const { collapsedGroups, setClosedGroups, setClosedTasks } = reveal;
  const { focusStart, focusChart } = view;
  const toolbar = (
    <div
      className="flex min-w-0 flex-wrap items-center gap-1.5"
      aria-label="ガントの操作"
    >
      {controls}
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="ガントの表示と操作"
            className="@max-[15rem]/main:w-full"
          >
            <EllipsisIcon />
            <span className="hidden sm:@min-[38rem]/main:inline @max-[15rem]/main:inline">
              表示・操作
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          aria-label="ガントの表示と操作"
          className="max-h-[min(75dvh,34rem)] w-[min(26rem,calc(100vw-1.5rem))] gap-3 overflow-y-auto [&_select]:max-w-full"
        >
          <fieldset className="flex min-w-0 flex-wrap items-center gap-2">
            <legend className="mb-2 text-xs font-semibold">表示</legend>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <GridColumnSettings
                {...columns}
                onWidth={(id, width) =>
                  columns.onWidth(
                    id,
                    id === "task" ? Math.max(180, width) : width,
                  )
                }
              />
              <select
                className="h-8 rounded-md border bg-background px-2 text-xs"
                aria-label="親タスクの表示"
                value={showParentOwn ? "own" : "aggregate"}
                onChange={(event) =>
                  setShowParentOwn(event.target.value === "own")
                }
              >
                <option value="aggregate">親の集約期間</option>
                <option value="own">親の自己予定</option>
              </select>
            </div>
            <select
              className="h-8 rounded-md border bg-background px-2 text-xs"
              aria-label="工数の表示単位"
              value={effortUnit}
              onChange={(event) =>
                setEffortUnit(
                  event.target.value === "minutes" ? "minutes" : "hours",
                )
              }
            >
              <option value="hours">時間</option>
              <option value="minutes">分</option>
              <option value="days" disabled>
                人日（換算設定なし）
              </option>
            </select>
            <label className="flex items-center gap-1 text-xs">
              <input
                type="checkbox"
                checked={showActual}
                onChange={(event) => setShowActual(event.target.checked)}
              />
              実績期間
            </label>
          </fieldset>
          <fieldset className="flex min-w-0 flex-wrap items-center gap-2 border-t pt-2">
            <legend className="mb-1 text-xs font-semibold">操作</legend>
            {canUpdate && (
              <div className="flex flex-wrap gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={
                    !planning.canUndo ||
                    planning.batch.isPending ||
                    planning.batch.unknown
                  }
                  onClick={planning.undo}
                >
                  元に戻す
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={
                    !planning.canRedo ||
                    planning.batch.isPending ||
                    planning.batch.unknown
                  }
                  onClick={planning.redo}
                >
                  やり直す
                </Button>
              </div>
            )}
            <Popover>
              <PopoverTrigger asChild>
                <Button type="button" size="sm" variant="outline">
                  工数集計
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-[min(40rem,calc(100vw-1.5rem))] space-y-2"
              >
                <GanttEffortOverview projectId={projectId} phases={phases} />
              </PopoverContent>
            </Popover>
            {internal && (
              <GanttWorkbookDialog
                projectId={projectId}
                start={toCalendarDateInput(range.start)}
                end={toCalendarDateInput(range.end)}
                rows={gridRows}
                hasUnsaved={Boolean(
                  Object.keys(planning.rows).length ||
                  planning.batch.unknown ||
                  planning.batch.isPending,
                )}
              />
            )}
            {internal && canUpdate && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setCalendarTarget({
                    date: toCalendarDateInput(toCalendarDate(new Date())),
                  })
                }
              >
                予定を追加
              </Button>
            )}
            {eventsQuery.error && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void eventsQuery.refetch()}
              >
                予定を再取得
              </Button>
            )}
            {canUpdate && !canReorder && (
              <span className="sr-only text-xs text-muted-foreground sm:not-sr-only">
                絞り込み中は並べ替えできません
              </span>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                const allClosed = groups.every((group) =>
                  collapsedGroups.has(group.key),
                );
                setClosedGroups(
                  allClosed ? "" : groups.map((group) => group.key).join(","),
                );
                if (allClosed) setClosedTasks("");
              }}
            >
              {groups.length > 0 &&
              groups.every((group) => collapsedGroups.has(group.key))
                ? "すべて展開"
                : "すべて閉じる"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                focusStart();
              }}
            >
              期間の先頭へ
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="sr-only focus:not-sr-only sm:not-sr-only"
              onClick={() => focusChart()}
            >
              日程表にフォーカス
            </Button>
          </fieldset>
        </PopoverContent>
      </Popover>
    </div>
  );
  return { toolbar } as const;
}

export function renderGanttHeading(
  view: ReturnType<typeof useGanttViewport>,
  calendar: ReturnType<typeof useGanttCalendar>,
  sheet: ReturnType<typeof useGanttSheet>,
  rows: ReturnType<typeof useGanttRows>,
  props: TasksGanttSectionProps,
  editing: ReturnType<typeof useGanttEditing>,
  creation: ReturnType<typeof useGanttCreation>,
  links: ReturnType<typeof useGanttDependencies>,
) {
  const { gridHeader, desktopHeader } = view;
  const {
    ganttGridStyle,
    visibleMilestones,
    internal,
    events,
    setCalendarTarget,
  } = calendar;
  const {
    showParentOwn,
    showActual,
    columns,
    methodFields,
    layoutWidth,
    clampSheetWidth,
    setSheetWidthPreview,
    setSavedSheetWidth,
  } = sheet;
  const { gridRows } = rows;
  const { canUpdate, effortUnit, displayUnit, onMilestoneSelect } = props;
  const { selection, selectVisible } = editing;
  const { dropDate } = creation;
  const { range } = links;
  const headerRow = (
    <div
      ref={gridHeader}
      role="row"
      aria-rowindex={1}
      className="sticky top-0 z-30 grid border-b bg-muted text-xs font-medium text-foreground"
      style={ganttGridStyle}
    >
      <div
        ref={desktopHeader}
        className={cn(
          "sticky left-0 z-10 hidden grid-rows-[1fr_auto] items-end border-r bg-muted @min-[50rem]:grid",
          GANTT_COLUMNS,
        )}
      >
        <div className="col-span-full flex min-w-0 flex-wrap items-center gap-x-3 px-2 py-1 text-[11px]">
          <span className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              className={cn(
                "inline-block w-4",
                showParentOwn
                  ? "h-1.5 rounded-sm bg-muted-foreground"
                  : "h-2 rounded-sm border border-s-2 border-muted-foreground/70 bg-muted-foreground/15",
              )}
            />
            {showParentOwn ? "親の自己予定" : "親の集約期間"}
          </span>
          <span>
            <span
              aria-hidden="true"
              className="mr-1 inline-block h-1.5 w-4 rounded-sm bg-muted-foreground"
            />
            自己予定
          </span>
          {showActual && <span>実績期間</span>}
          <span className="text-[var(--status-danger-fg)]">│ 今日</span>
          <span>土日・休日</span>
          <span className="ml-auto tabular-nums">{gridRows.length}件表示</span>
        </div>
        {columns.columns
          .filter((column) => column.visible)
          .map((column) => (
            <span
              key={column.id}
              role="columnheader"
              className="truncate px-1.5 py-1"
            >
              {column.id === "selection" && canUpdate && (
                <input
                  type="checkbox"
                  className="mr-2 size-3 accent-primary"
                  aria-label="表示中のタスクをすべて選択"
                  checked={selection.hasAll}
                  onChange={(event) => {
                    selectVisible(event.target.checked);
                  }}
                />
              )}
              {column.id === "estimate" && methodFields.length ? (
                <span
                  className="grid items-end gap-1"
                  style={{
                    gridTemplateColumns: `repeat(${methodFields.length},minmax(0,1fr)) 4.5rem`,
                  }}
                >
                  {methodFields.map((field) => (
                    <span
                      key={field}
                      className="truncate"
                      title={sheetLabels[field]}
                    >
                      {sheetLabels[field]}
                    </span>
                  ))}
                  <span>算出（{ganttEffortLabel(effortUnit)}）</span>
                </span>
              ) : column.id === "selection" ? (
                <span className="sr-only">行選択</span>
              ) : ["estimate", "planned", "actual", "remaining"].includes(
                  column.id,
                ) ? (
                `${column.label}（${ganttEffortLabel(effortUnit)}）`
              ) : (
                column.label
              )}
            </span>
          ))}
        <GridColumnResizeHandle
          label="ガント表の幅"
          width={layoutWidth}
          clamp={clampSheetWidth}
          onPreview={setSheetWidthPreview}
          onResize={setSavedSheetWidth}
        />
      </div>
      <span
        role="columnheader"
        className="sticky left-0 z-10 flex items-end border-r bg-muted px-2 py-2 @min-[50rem]:hidden"
      >
        WBS / タスク
      </span>
      <DragLayer source={dropDate}>
        {(highlightedDropDate) => (
          <GanttTimelineHeader
            range={range}
            displayUnit={displayUnit}
            milestones={visibleMilestones}
            events={internal ? events : undefined}
            onCalendarEdit={
              internal && canUpdate ? setCalendarTarget : undefined
            }
            highlightedDropDate={highlightedDropDate}
            canUpdate={canUpdate}
            onMilestoneSelect={onMilestoneSelect}
          />
        )}
      </DragLayer>
    </div>
  );
  return { headerRow } as const;
}
