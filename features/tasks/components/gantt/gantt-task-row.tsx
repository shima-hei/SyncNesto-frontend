"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PencilIcon,
  TriangleAlertIcon,
} from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import type {
  EstimateWorksheetRow,
  PhaseListItem,
  ProjectEstimateStandard,
  TaskRead,
} from "@/lib/api/generated/model";
import { formatDate, toCalendarDateInput } from "@/lib/format/date";
import { cn } from "@/lib/utils";

import { getTaskStatusLabel } from "../../constants/task-options";
import {
  displayedPlanningValues,
  type TaskPlanningController,
} from "../../hooks/use-task-planning";
import type { GanttDependencyWarning } from "../../lib/gantt-dependency-warnings";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  getActualBarStyle,
  getClientDate,
  getDraggedDateRange,
  getPointerDate,
  getTimelineBarStyle,
  type DateRange,
  type GanttDragMode,
  type GanttDragState,
  type GanttGridStyle,
} from "../../lib/gantt-timeline";
import type { GanttTaskSummary } from "../../lib/planning-phases";
import { ganttDateLabel, type GanttEffortUnit } from "../../lib/gantt-display";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  getDraggedUnscheduledTaskId,
  hasDraggedUnscheduledTask,
} from "../../lib/task-gantt-dnd";
import { PlanningAssigneeCell } from "../shared/planning-assignee-cell";
import { getTaskStatusTone } from "../shared/task-badges";
import { TaskPhaseCell } from "../shared/task-phase-cell";
import { GanttDependencyBadge } from "./gantt-dependency-badge";
import { GanttOrderHandle, type GanttOrderControl } from "./gantt-order-handle";
import {
  GANTT_COLUMNS,
  GanttPlanningCells,
  GanttStatusProgress,
  type GanttColumn,
} from "./gantt-planning-cells";
import type { GanttTaskCreateTarget } from "../../lib/gantt-rows";
import { GanttQuickTask } from "./gantt-quick-task";
import { DropDateHighlight } from "./gantt-timeline-overlays";

export function GanttTaskRow({
  phases,
  rowIndex,
  task,
  detailHref,
  hierarchyPath,
  mountedLayouts,
  warnings,
  range,
  summary,
  showParentOwn,
  showActual,
  effortUnit,
  selected,
  inspectorSelected,
  dependencyState,
  hasOverdueAssumption,
  selectionControl,
  columns,
  renderCell,
  onTab,
  estimateStandard,
  estimateInput,
  onOpenEstimate,
  gridStyle,
  assigneeLabel,
  assigneeAvatarUrl,
  orderControl,
  addChild,
  highlightedDropDate,
  unscheduledTasks,
  hasChildren,
  isCollapsed,
  canUpdate,
  planning,
  canEditPlanning,
  onToggleCollapse,
  onDragActive,
  onOpenDetail,
  onInspectDependency,
  onJumpToDate,
  onDropUnscheduledTask,
  onDropDateHover,
  onDropDateClear,
}: {
  phases: PhaseListItem[];
  rowIndex: number;
  task: TaskRead;
  detailHref: string;
  hierarchyPath: string;
  mountedLayouts: { desktop: boolean; compact: boolean };
  warnings: readonly GanttDependencyWarning[];
  range: DateRange;
  summary?: GanttTaskSummary;
  showParentOwn: boolean;
  showActual: boolean;
  effortUnit: GanttEffortUnit;
  selected: boolean;
  inspectorSelected: boolean;
  dependencyState?: "related" | "muted";
  hasOverdueAssumption: boolean;
  selectionControl?: ReactNode;
  columns: GanttColumn[];
  renderCell: (column: GanttColumn, child: ReactNode) => ReactNode;
  onTab: (column: GanttColumn, backward: boolean) => void;
  estimateStandard?: ProjectEstimateStandard["method"];
  estimateInput?: EstimateWorksheetRow;
  onOpenEstimate?: () => void;
  gridStyle: GanttGridStyle;
  assigneeLabel: string;
  assigneeAvatarUrl?: string | null;
  orderControl?: GanttOrderControl;
  addChild?: ReactNode;
  highlightedDropDate: string | null;
  unscheduledTasks: TaskRead[];
  hasChildren: boolean;
  isCollapsed: boolean;
  canUpdate: boolean;
  planning: TaskPlanningController;
  canEditPlanning: boolean;
  onToggleCollapse: () => void;
  onDragActive: (active: boolean) => void;
  onOpenDetail: (taskId: number, trigger: HTMLButtonElement) => void;
  onInspectDependency: (trigger: HTMLButtonElement) => void;
  onJumpToDate: (date: string) => void;
  onDropUnscheduledTask: (task: TaskRead, dropDate: Date) => Promise<unknown>;
  onDropDateHover: (date: string | null) => void;
  onDropDateClear: () => void;
}) {
  const drawnRow = planning.rows[task.id];
  const { startDate, dueDate } = displayedPlanningValues(drawnRow, task);
  const [dragState, setDragState] = useState<GanttDragState | null>(null);
  const [preview, setPreview] = useState<{
    startDate: string;
    dueDate: string;
  } | null>(null);
  const autoSave = useRef(false);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const pointerX = useRef<number | null>(null);
  const dragMoved = useRef(false);
  const plannedStart = preview?.startDate ?? startDate;
  const plannedEnd = preview?.dueDate ?? dueDate;
  const aggregate = hasChildren && !showParentOwn ? summary : undefined;
  const canDrag = canUpdate && !aggregate;
  const start = new Date(plannedStart || plannedEnd);
  const end = new Date(plannedEnd || plannedStart);
  const reversed = Boolean(
    plannedStart && plannedEnd && plannedStart > plannedEnd,
  );
  const hasPlannedDates = Boolean(startDate || dueDate);
  const plannedBarStyle =
    !aggregate && (plannedStart || plannedEnd)
      ? getTimelineBarStyle(start, end, range)
      : null;
  const aggregateStart = aggregate?.start ?? aggregate?.end;
  const aggregateEnd = aggregate?.end ?? aggregate?.start;
  const summaryBar =
    aggregateStart && aggregateEnd
      ? getTimelineBarStyle(
          new Date(aggregateStart),
          new Date(aggregateEnd),
          range,
        )
      : null;
  const actualBarStyle = showActual ? getActualBarStyle(task, range) : null;
  const focusedOwnBar =
    aggregate && dependencyState === "related"
      ? getTimelineBarStyle(start, end, range)
      : null;
  const partialDate = plannedStart
    ? plannedEnd
      ? null
      : "終了予定日未設定"
    : plannedEnd
      ? "開始日未設定"
      : null;
  useEffect(() => {
    if (!dragState) return;
    const region = timelineRef.current?.closest<HTMLElement>(
      "[data-gantt-scroll]",
    );
    let animation = 0;
    const autoScroll = () => {
      const x = pointerX.current;
      if (x !== null && region) {
        const bounds = region.getBoundingClientRect();
        const gridWidth =
          timelineRef.current?.previousElementSibling?.getBoundingClientRect()
            .width ?? 0;
        const left = bounds.left + gridWidth;
        const amount = x > bounds.right - 28 ? 12 : x < left + 20 ? -12 : 0;
        if (amount) {
          const previous = region.scrollLeft;
          region.scrollLeft += amount;
          if (region.scrollLeft !== previous) {
            const date = getClientDate(
              Math.max(left, x),
              range,
              timelineRef.current,
            );
            if (date) {
              dragMoved.current = true;
              setPreview(getDraggedDateRange(dragState, date));
            }
          }
        }
      }
      animation = requestAnimationFrame(autoScroll);
    };
    animation = requestAnimationFrame(autoScroll);
    return () => cancelAnimationFrame(animation);
  }, [dragState, range]);
  const updateDraggedRange = (event: React.PointerEvent<HTMLElement>) => {
    if (!dragState) {
      return;
    }

    pointerX.current = event.clientX;
    const pointedDate = getPointerDate(event, range, timelineRef.current);

    if (!pointedDate) {
      return;
    }

    if (
      !dragMoved.current &&
      toCalendarDateInput(pointedDate) === dragState.anchorDate
    )
      return;
    dragMoved.current = true;
    const nextRange = getDraggedDateRange(dragState, pointedDate);

    setPreview(nextRange);
  };
  const cancelDrag = () => {
    setDragState(null);
    setPreview(null);
    pointerX.current = null;
    onDragActive(false);
  };
  const finishDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (!dragState) {
      return;
    }

    const pointedDate = getPointerDate(event, range, timelineRef.current);
    const nextRange = pointedDate
      ? getDraggedDateRange(dragState, pointedDate)
      : { startDate, dueDate };

    if (
      dragState.mode === "draw" ||
      dragMoved.current ||
      (pointedDate && toCalendarDateInput(pointedDate) !== dragState.anchorDate)
    ) {
      if (autoSave.current) void planning.commit(task, nextRange);
      else planning.edit(task, nextRange);
    }
    cancelDrag();

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };
  const startDrag = (
    event: React.PointerEvent<HTMLElement>,
    mode: GanttDragMode,
  ) => {
    if (!canDrag || event.button !== 0 || event.pointerType === "touch") {
      return;
    }

    const anchorDate = getPointerDate(event, range, timelineRef.current);

    if (!anchorDate) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    timelineRef.current?.setPointerCapture(event.pointerId);
    timelineRef.current?.focus({ preventScroll: true });
    pointerX.current = event.clientX;
    dragMoved.current = false;
    autoSave.current = !drawnRow || drawnRow.status === "pending";
    onDragActive(true);
    setDragState({
      mode,
      anchorDate: toCalendarDateInput(anchorDate),
      originalStartDate: startDate,
      originalDueDate: dueDate,
    });
    if (mode === "draw") {
      const date = toCalendarDateInput(anchorDate);
      setPreview({ startDate: date, dueDate: date });
    }
  };

  return (
    <div
      role="row"
      aria-rowindex={rowIndex}
      className={cn("group/gantt-row grid h-full", selected && "bg-primary/5")}
      data-gantt-row-selected={selected || undefined}
      data-gantt-dependency-row={dependencyState}
      style={gridStyle}
    >
      <div
        className={cn(
          "sticky left-0 z-10 min-w-0 border-r bg-background",
          selected &&
            "bg-[color-mix(in_oklab,var(--primary)_7%,var(--background))]",
          inspectorSelected && "shadow-[inset_2px_0_var(--primary)]",
          dependencyState === "related" &&
            "bg-[color-mix(in_oklab,var(--primary)_12%,var(--background))]",
          dependencyState === "muted" && "text-muted-foreground",
        )}
      >
        {mountedLayouts.desktop && (
          <div
            className={cn(
              "hidden min-h-8 items-stretch @min-[50rem]:grid",
              GANTT_COLUMNS,
            )}
          >
            {renderCell("selection", selectionControl)}
            {columns.includes("wbs") &&
              renderCell(
                "wbs",
                <span
                  className="truncate px-1 text-xs tabular-nums text-muted-foreground"
                  title={summary?.number}
                >
                  {summary?.number}
                </span>,
              )}
            {renderCell(
              "task",
              <GanttRowTitle
                task={task}
                hierarchyPath={hierarchyPath}
                summary={summary}
                hasOverdueAssumption={hasOverdueAssumption}
                orderControl={orderControl}
                addChild={addChild}
                warnings={warnings}
                hasChildren={hasChildren}
                isCollapsed={isCollapsed}
                onToggleCollapse={onToggleCollapse}
                onOpenDetail={onOpenDetail}
                onInspectDependency={onInspectDependency}
                inspectorSelected={inspectorSelected}
              />,
            )}
            {columns.includes("code") &&
              renderCell(
                "code",
                <Link
                  href={detailHref}
                  prefetch={false}
                  title={task.task_code}
                  className="truncate rounded-sm px-1 text-xs text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {task.task_code}
                </Link>,
              )}
            {columns.includes("phase") &&
              renderCell(
                "phase",
                <button
                  type="button"
                  className="flex min-w-0 items-center rounded-sm px-1 text-xs hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                  aria-label={`${task.task_code}の工程を確認`}
                  onClick={(event) =>
                    onOpenDetail(task.id, event.currentTarget)
                  }
                >
                  <TaskPhaseCell task={task} phases={phases} editable={false} />
                </button>,
              )}
            {columns.includes("assignee") &&
              renderCell(
                "assignee",
                <PlanningAssigneeCell
                  displayEmptyAsDash
                  task={task}
                  planning={planning}
                  editable={canUpdate}
                  name={assigneeLabel}
                  avatarUrl={assigneeAvatarUrl}
                />,
              )}
            <GanttPlanningCells
              task={task}
              planning={planning}
              editable={canUpdate}
              visible={columns}
              renderCell={renderCell}
              onTab={onTab}
              canEditEstimate={
                canUpdate &&
                estimateStandard === "simple" &&
                task.estimated_basis === "own"
              }
              estimateStandard={estimateStandard}
              estimateInput={estimateInput}
              onOpenEstimate={onOpenEstimate}
              aggregate={aggregate}
              referenceYear={String(range.start.getUTCFullYear())}
              effortUnit={effortUnit}
            />
          </div>
        )}
        {mountedLayouts.compact && (
          <div className="flex min-w-0 flex-col gap-1 @min-[50rem]:hidden">
            <GanttRowTitle
              task={task}
              hierarchyPath={hierarchyPath}
              summary={summary}
              hasOverdueAssumption={hasOverdueAssumption}
              selectionControl={selectionControl}
              orderControl={orderControl}
              addChild={addChild}
              warnings={warnings}
              hasChildren={hasChildren}
              isCollapsed={isCollapsed}
              onToggleCollapse={onToggleCollapse}
              onOpenDetail={onOpenDetail}
              onInspectDependency={onInspectDependency}
              inspectorSelected={inspectorSelected}
            />
            <div className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
              <PlanningAssigneeCell
                compact
                displayEmptyAsDash
                task={task}
                planning={planning}
                editable={canUpdate}
                name={assigneeLabel}
                avatarUrl={assigneeAvatarUrl}
              />
              <GanttStatusProgress
                status={task.status}
                progress={task.progress_percent}
              />
              {!hasPlannedDates && (
                <span className="hidden min-[540px]:inline">未日程</span>
              )}
              {canEditPlanning ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="ml-auto size-7 shrink-0 min-[540px]:w-auto"
                  aria-label="計画を編集"
                  onClick={(event) =>
                    planning.openEditor(task, event.currentTarget)
                  }
                >
                  <PencilIcon aria-hidden className="min-[540px]:hidden" />
                  <span className="hidden min-[540px]:inline">計画を編集</span>
                </Button>
              ) : null}
            </div>
          </div>
        )}
      </div>
      <div
        ref={timelineRef}
        tabIndex={-1}
        data-gantt-timeline={task.id}
        className={cn(
          "relative flex min-h-8 flex-col justify-center",
          canDrag && !hasPlannedDates && "cursor-crosshair",
        )}
        onPointerDown={(event) => {
          if (!hasPlannedDates) startDrag(event, "draw");
        }}
        onPointerMove={updateDraggedRange}
        onPointerUp={finishDrag}
        onPointerCancel={cancelDrag}
        onLostPointerCapture={() => {
          if (dragState) cancelDrag();
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && dragState) {
            event.preventDefault();
            event.stopPropagation();
            cancelDrag();
          }
        }}
        onDragOver={(event) => {
          if (!canDrag || !hasDraggedUnscheduledTask(event.dataTransfer)) {
            return;
          }

          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
          const hoverDate = getClientDate(
            event.clientX,
            range,
            timelineRef.current,
          );

          if (hoverDate) {
            onDropDateHover(toCalendarDateInput(hoverDate));
          }
        }}
        onDrop={(event) => {
          if (!canDrag) {
            return;
          }

          const taskId = getDraggedUnscheduledTaskId(event.dataTransfer);
          const droppedTask = unscheduledTasks.find(
            (candidate) => candidate.id === taskId,
          );
          const dropDate = getClientDate(
            event.clientX,
            range,
            timelineRef.current,
          );

          if (!droppedTask || !dropDate) {
            return;
          }

          event.preventDefault();
          onDropDateClear();
          onDropUnscheduledTask(droppedTask, dropDate).catch(() => undefined);
        }}
        onDragLeave={(event) => {
          if (
            !event.currentTarget.contains(event.relatedTarget as Node | null)
          ) {
            onDropDateClear();
          }
        }}
      >
        <DropDateHighlight date={highlightedDropDate} range={range} />
        {aggregate && summaryBar && (
          <div
            className={cn(
              "absolute -translate-y-1/2",
              focusedOwnBar ? "top-[19%]" : "top-1/2",
            )}
            style={summaryBar}
          >
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  data-gantt-aggregate-bar=""
                  className={cn(
                    "block w-full overflow-hidden rounded-sm border border-muted-foreground/55 border-s-2 border-s-muted-foreground bg-muted-foreground/12 ps-2 pe-2 text-start text-[10px] leading-3 text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                    focusedOwnBar ? "h-2" : "h-4",
                    dependencyState === "muted" && "opacity-60",
                  )}
                  aria-label={`${task.title}の親の集約期間 ${ganttDateLabel(aggregate.start)}〜${ganttDateLabel(aggregate.end)}、読み取り専用`}
                  title={`親の集約期間 ${ganttDateLabel(aggregate.start)}〜${ganttDateLabel(aggregate.end)}・予定未確定 ${aggregate.undated}件・完了 ${aggregate.done}/${aggregate.count}件`}
                >
                  <span className="overflow-hidden text-clip whitespace-nowrap">
                    {!focusedOwnBar &&
                      `集約 · 完了 ${aggregate.done}/${aggregate.count}`}
                  </span>
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="space-y-1 text-xs"
                aria-label="親の集約期間"
              >
                <p className="font-medium">{task.title}の集約期間</p>
                <p>
                  {ganttDateLabel(aggregate.start)}〜
                  {ganttDateLabel(aggregate.end)}
                </p>
                <p>
                  完了 {aggregate.done}/{aggregate.count}件 · 予定未確定{" "}
                  {aggregate.undated}件
                </p>
                <p className="text-muted-foreground">
                  親と子孫の予定を集約。完了はステータスが完了のタスク。
                </p>
              </PopoverContent>
            </Popover>
            <GanttContinuation
              start={aggregate.start}
              end={aggregate.end}
              range={range}
              onJump={onJumpToDate}
            />
          </div>
        )}
        {focusedOwnBar && (
          <span
            data-gantt-focused-own-plan=""
            className="pointer-events-none absolute top-1/2 block h-3 -translate-y-1/2 overflow-hidden rounded-sm border-2 border-[var(--status-info-chart)] bg-info/25 px-0.5 text-[8px] leading-2 whitespace-nowrap"
            style={focusedOwnBar}
            aria-label={`親の自己予定 ${ganttDateLabel(plannedStart)}〜${ganttDateLabel(plannedEnd)}`}
            title="親の自己予定"
          >
            自己予定
          </span>
        )}
        {reversed && (
          <span
            role="img"
            className="absolute left-1 flex items-center gap-1 text-xs text-destructive"
            aria-label={`自己予定の開始日 ${ganttDateLabel(plannedStart)} が終了日 ${ganttDateLabel(plannedEnd)} より後です`}
            title={`開始 ${ganttDateLabel(plannedStart)} · 終了 ${ganttDateLabel(plannedEnd)}`}
          >
            <TriangleAlertIcon className="size-3" aria-hidden />
            日付を確認
          </span>
        )}
        {plannedBarStyle ? (
          <div
            className={cn(
              "group/gantt-bar relative h-3.5 rounded-sm border border-[color:var(--gantt-status-edge)] bg-[color-mix(in_oklab,var(--gantt-status-color)_48%,var(--background))] data-[editable=true]:cursor-grab data-[dragging=true]:cursor-grabbing forced-colors:border-[CanvasText]",
              partialDate && "border-dashed",
              dependencyState === "related" &&
                "ring-2 ring-[var(--status-info-chart)] ring-offset-1 ring-offset-background",
              dependencyState === "muted" && "opacity-60",
            )}
            data-gantt-planned-bar=""
            data-gantt-bar-tone={getTaskStatusTone(task.status)}
            data-editable={canDrag ? "true" : undefined}
            data-dragging={dragState?.mode === "move" ? "true" : undefined}
            style={{ ...plannedBarStyle, ...getStatusBarColors(task.status) }}
            title={`${hasChildren ? "親の自己予定" : "自己予定"}・${task.title}・${getTaskStatusLabel(task.status)} ${task.progress_percent ?? 0}%・${plannedStart ? formatDate(plannedStart) : "開始未設定"}〜${plannedEnd ? formatDate(plannedEnd) : "終了未設定"}`}
            onPointerDown={(event) => startDrag(event, "move")}
          >
            <div
              className="h-full rounded bg-[var(--gantt-status-color)] forced-colors:border-b-2 forced-colors:border-[CanvasText]"
              style={{ width: `${task.progress_percent ?? 0}%` }}
            />
            {hasChildren && (
              <span
                className="pointer-events-none absolute inset-y-0 start-0 px-0.5 text-[9px] leading-3 text-foreground"
                aria-hidden="true"
              >
                自
              </span>
            )}
            {partialDate && <span className="sr-only">{partialDate}</span>}
            <GanttContinuation
              start={plannedStart}
              end={plannedEnd}
              range={range}
              onJump={onJumpToDate}
            />
            {canDrag ? (
              <>
                {start >= range.start ? (
                  <button
                    type="button"
                    className={cn(
                      "absolute inset-y-0 left-0 w-[min(8px,25%)] cursor-ew-resize rounded-l-sm bg-[var(--gantt-status-edge)] opacity-0 group-hover/gantt-bar:opacity-100 group-focus-within/gantt-bar:opacity-100",
                      (selected || dragState) && "opacity-100",
                    )}
                    aria-label={`${task.task_code}の開始日をドラッグで変更`}
                    onPointerDown={(event) => startDrag(event, "start")}
                  />
                ) : null}
                {end <= range.end ? (
                  <button
                    type="button"
                    className={cn(
                      "absolute inset-y-0 right-0 w-[min(8px,25%)] cursor-ew-resize rounded-r-sm bg-[var(--gantt-status-edge)] opacity-0 group-hover/gantt-bar:opacity-100 group-focus-within/gantt-bar:opacity-100",
                      (selected || dragState) && "opacity-100",
                    )}
                    aria-label={`${task.task_code}の終了予定日をドラッグで変更`}
                    onPointerDown={(event) => startDrag(event, "end")}
                  />
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}
        {actualBarStyle ? (
          <div
            className="pointer-events-none absolute bottom-1 h-1 rounded-full bg-foreground/60"
            style={actualBarStyle}
            title={`実績: ${formatDate(task.actual_start_date)} - ${formatDate(task.actual_end_date)}`}
          />
        ) : null}
      </div>
    </div>
  );
}

function GanttContinuation({
  start,
  end,
  range,
  onJump,
}: {
  start?: string | null;
  end?: string | null;
  range: DateRange;
  onJump: (date: string) => void;
}) {
  const before = start && new Date(start) < range.start;
  const after = end && new Date(end) > range.end;
  return (
    <>
      {[
        {
          show: before,
          date: start,
          Icon: ChevronLeftIcon,
          edge: "left",
          name: "開始日",
        },
        {
          show: after,
          date: end,
          Icon: ChevronRightIcon,
          edge: "right",
          name: "終了予定日",
        },
      ].map(({ show, date, Icon, edge, name }) =>
        show && date ? (
          <button
            key={edge}
            type="button"
            data-gantt-continuation={edge}
            aria-label={`表示期間外の${name} ${ganttDateLabel(date)}へ移動`}
            title={`表示期間外の${name} ${ganttDateLabel(date)}へ移動`}
            className={cn(
              "absolute inset-y-0 z-10 flex min-w-3 items-center justify-center rounded-sm bg-background/80 text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring",
              edge === "left" ? "left-0" : "right-0",
            )}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => onJump(date)}
          >
            <Icon className="size-3" aria-hidden />
          </button>
        ) : null,
      )}
    </>
  );
}

export function GanttChildQuickRow({
  projectId,
  target,
  planning,
  gridStyle,
  onCreated,
  onClose,
  onDraftChange,
}: {
  projectId: number;
  target: GanttTaskCreateTarget;
  planning: TaskPlanningController;
  gridStyle: GanttGridStyle;
  onCreated: (task: TaskRead) => void;
  onClose: () => void;
  onDraftChange: (dirty: boolean) => void;
}) {
  return (
    <div className="grid" style={gridStyle} data-gantt-create-row="">
      <div className="sticky left-0 z-10 min-w-0 border-r bg-muted">
        <p
          className="truncate px-2 pt-1 text-xs font-medium"
          title={target.label}
        >
          {target.parentTaskId
            ? `${target.label}（${target.parentCode ?? target.parentTaskId}）の子タスクを追加`
            : `${target.label}と同じ階層に追加`}
        </p>
        <GanttQuickTask
          projectId={projectId}
          planning={planning}
          open
          target={target}
          onCreated={onCreated}
          onClose={onClose}
          onDraftChange={onDraftChange}
        />
      </div>
    </div>
  );
}

function getStatusBarColors(status?: string | null): CSSProperties {
  const tone = getTaskStatusTone(status);
  const edge = tone === "resolved" || tone === "returned" ? "border" : "fg";
  return {
    "--gantt-status-color": `var(--status-${tone}-chart)`,
    "--gantt-status-edge": `var(--status-${tone}-${edge})`,
  } as CSSProperties;
}

function GanttRowTitle({
  task,
  hierarchyPath,
  summary,
  hasOverdueAssumption,
  selectionControl,
  orderControl,
  addChild,
  warnings,
  hasChildren,
  isCollapsed,
  onToggleCollapse,
  onOpenDetail,
  onInspectDependency,
  inspectorSelected,
}: {
  task: TaskRead;
  hierarchyPath: string;
  summary?: GanttTaskSummary;
  hasOverdueAssumption: boolean;
  selectionControl?: ReactNode;
  orderControl?: GanttOrderControl;
  addChild?: ReactNode;
  warnings: readonly GanttDependencyWarning[];
  hasChildren: boolean;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onOpenDetail: (taskId: number, trigger: HTMLButtonElement) => void;
  onInspectDependency: (trigger: HTMLButtonElement) => void;
  inspectorSelected: boolean;
}) {
  return (
    <div className="flex w-full min-w-0 items-center gap-0.5">
      {selectionControl}
      {summary && summary.depth > 0 && (
        <span
          aria-hidden
          className="shrink-0"
          style={{ width: Math.min(summary.depth, 5) * 8 }}
        />
      )}
      {hasChildren ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="h-7 w-7 shrink-0"
          aria-label={isCollapsed ? "子タスクを展開" : "子タスクを折りたたむ"}
          aria-expanded={!isCollapsed}
          onClick={onToggleCollapse}
        >
          {isCollapsed ? <ChevronRightIcon /> : <ChevronDownIcon />}
        </Button>
      ) : task.parent_task_id ? (
        <span
          aria-hidden
          className="w-3 shrink-0 text-xs text-muted-foreground"
        >
          └
        </span>
      ) : null}
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-expanded={inspectorSelected}
            data-gantt-task-title=""
            className={cn(
              "min-w-0 flex-1 rounded-sm px-1 py-1 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring",
              hasChildren && "font-semibold",
            )}
            onClick={(event) => onOpenDetail(task.id, event.currentTarget)}
          >
            <span className="block truncate text-sm">{task.title}</span>
            <span className="sr-only"> {task.task_code}</span>
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-96 break-words">
          {summary?.number} {hierarchyPath}
        </TooltipContent>
      </Tooltip>
      {addChild}
      {orderControl && (
        <span className="shrink-0 opacity-0 group-data-[gantt-row-selected=true]/gantt-row:opacity-100 group-hover/gantt-row:opacity-100 group-focus-within/gantt-row:opacity-100 [@media(hover:none)]:opacity-100">
          <GanttOrderHandle {...orderControl} />
        </span>
      )}
      {hasOverdueAssumption && (
        <Link
          href={`/projects/joined/${task.project_id}/planning?planningView=dependencies`}
          prefetch={false}
          aria-label="前提の期限超過"
          title="前提の期限超過"
          className="shrink-0 rounded-sm px-0.5 text-xs font-bold text-destructive"
        >
          ⚠
        </Link>
      )}
      {warnings.length ? (
        <GanttDependencyBadge
          taskLabel={task.task_code || task.title}
          warnings={warnings}
          onInspect={onInspectDependency}
        />
      ) : null}
    </div>
  );
}
