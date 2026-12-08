"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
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
import { GanttQuickTask } from "./gantt-quick-task";
import { DropDateHighlight } from "./gantt-timeline-overlays";

export function GanttTaskRow({
  phases,
  task,
  mountedLayouts,
  warnings,
  range,
  summary,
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
  onDropUnscheduledTask,
  onDropDateHover,
  onDropDateClear,
}: {
  phases: PhaseListItem[];
  task: TaskRead;
  mountedLayouts: { desktop: boolean; compact: boolean };
  warnings: readonly GanttDependencyWarning[];
  range: DateRange;
  summary?: GanttTaskSummary;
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
  const start = new Date(plannedStart || plannedEnd);
  const end = new Date(plannedEnd || plannedStart);
  const hasPlannedDates = Boolean(startDate || dueDate);
  const plannedBarStyle =
    plannedStart || plannedEnd ? getTimelineBarStyle(start, end, range) : null;
  const summaryBar =
    summary && summary.count > 1 && summary.start && summary.end
      ? getTimelineBarStyle(
          new Date(summary.start),
          new Date(summary.end),
          range,
        )
      : null;
  const actualBarStyle = getActualBarStyle(task, range);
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
    if (!canUpdate || event.button !== 0 || event.pointerType === "touch") {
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
      className={cn("grid", hasChildren && "bg-muted/60")}
      style={gridStyle}
    >
      <div
        className={cn(
          "sticky left-0 z-10 min-w-0 border-r bg-background",
          hasChildren && "bg-muted",
        )}
      >
        {mountedLayouts.desktop && (
          <div
            className={cn(
              "hidden min-h-8 items-stretch @min-[50rem]:grid",
              GANTT_COLUMNS,
            )}
          >
            {renderCell(
              "task",
              <GanttRowTitle
                task={task}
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
              />,
            )}
            {columns.includes("phase") &&
              renderCell(
                "phase",
                <TaskPhaseCell
                  task={task}
                  phases={phases}
                  editable={canUpdate && !planning.rows[task.id]}
                  compact
                />,
              )}
            {columns.includes("assignee") &&
              renderCell(
                "assignee",
                <PlanningAssigneeCell
                  compact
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
            />
          </div>
        )}
        {mountedLayouts.compact && (
          <div className="flex min-w-0 flex-col gap-1 @min-[50rem]:hidden">
            <GanttRowTitle
              task={task}
              summary={summary}
              hasOverdueAssumption={hasOverdueAssumption}
              selectionControl={selectionControl}
              orderControl={orderControl}
              addChild={
                <>
                  {canUpdate && (
                    <TaskPhaseCell
                      task={task}
                      phases={phases}
                      editable={!planning.pendingDraft && !drawnRow}
                      compact
                    />
                  )}
                  {addChild}
                </>
              }
              warnings={warnings}
              hasChildren={hasChildren}
              isCollapsed={isCollapsed}
              onToggleCollapse={onToggleCollapse}
              onOpenDetail={onOpenDetail}
            />
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <PlanningAssigneeCell
                compact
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
              {!hasPlannedDates && <span>未日程</span>}
              {canEditPlanning ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7"
                  onClick={(event) =>
                    planning.openEditor(task, event.currentTarget)
                  }
                >
                  計画を編集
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
          canUpdate && !hasPlannedDates && "cursor-crosshair",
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
          if (!canUpdate || !hasDraggedUnscheduledTask(event.dataTransfer)) {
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
          if (!canUpdate) {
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
        {summaryBar && (
          <div
            className="pointer-events-none absolute top-0.5 h-1 rounded-sm bg-foreground/55"
            style={summaryBar}
            title={
              summary
                ? `取得済みの配下を含む予定 ${summary.start}〜${summary.end}・未確定 ${summary.undated}件・完了 ${summary.done}/${summary.count}件・見積小計 ${summary.estimate.minutes}分（未入力 ${summary.estimate.missing}件、未確認 ${summary.estimate.unreviewed}件）`
                : undefined
            }
          />
        )}
        {plannedBarStyle ? (
          <div
            className="relative h-4 rounded-sm border border-[color:var(--gantt-status-edge)] bg-[color-mix(in_oklab,var(--gantt-status-color)_45%,var(--background))] data-[editable=true]:cursor-grab data-[dragging=true]:cursor-grabbing forced-colors:border-[CanvasText]"
            data-gantt-planned-bar=""
            data-gantt-bar-tone={getTaskStatusTone(task.status)}
            data-editable={canUpdate ? "true" : undefined}
            data-dragging={dragState?.mode === "move" ? "true" : undefined}
            style={{ ...plannedBarStyle, ...getStatusBarColors(task.status) }}
            title={`${getTaskStatusLabel(task.status)} ${task.progress_percent ?? 0}% · ${formatDate(plannedStart)} – ${formatDate(plannedEnd)}`}
            onPointerDown={(event) => startDrag(event, "move")}
          >
            <div
              className="h-full rounded bg-[var(--gantt-status-color)] forced-colors:border-b-2 forced-colors:border-[CanvasText]"
              style={{ width: `${task.progress_percent ?? 0}%` }}
            />
            {canUpdate ? (
              <>
                {start >= range.start ? (
                  <button
                    type="button"
                    className="absolute top-0 bottom-0 left-0 w-2 cursor-ew-resize rounded-l-full bg-[var(--gantt-status-edge)]"
                    aria-label={`${task.task_code}の開始日をドラッグで変更`}
                    onPointerDown={(event) => startDrag(event, "start")}
                  />
                ) : null}
                {end <= range.end ? (
                  <button
                    type="button"
                    className="absolute top-0 right-0 bottom-0 w-2 cursor-ew-resize rounded-r-full bg-[var(--gantt-status-edge)]"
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

export function GanttChildQuickRow({
  projectId,
  task,
  phase,
  planning,
  gridStyle,
  onCreated,
}: {
  projectId: number;
  task: TaskRead;
  phase: string;
  planning: TaskPlanningController;
  gridStyle: GanttGridStyle;
  onCreated: (task: TaskRead) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid" style={gridStyle}>
      <div className="sticky left-0 z-10 min-w-0 border-r bg-muted">
        {open ? (
          <div className="p-1">
            <GanttQuickTask
              projectId={projectId}
              planning={planning}
              open
              target={{
                label: task.title,
                phaseAssignment: phase,
                parentTaskId: task.id,
              }}
              onCreated={onCreated}
            />
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setOpen(false)}
            >
              入力欄を閉じる
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 text-xs text-muted-foreground"
            aria-label={`${task.task_code}配下にタスクを追加`}
            onClick={() => setOpen(true)}
          >
            ＋ 子タスクを追加
          </Button>
        )}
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
}: {
  task: TaskRead;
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
}) {
  return (
    <div className="flex w-full min-w-0 items-center gap-0.5">
      {selectionControl}
      <span
        className="w-8 shrink-0 truncate text-[11px] tabular-nums text-muted-foreground"
        title={summary?.number}
      >
        {summary?.number}
      </span>
      <Link
        href={`/projects/joined/${task.project_id}/tasks/${task.id}`}
        prefetch={false}
        title={task.task_code}
        className="hidden w-[4.2rem] shrink-0 truncate rounded-sm text-[11px] text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring @min-[50rem]:block"
      >
        {task.task_code}
      </Link>
      {summary && summary.depth > 0 && (
        <span
          aria-hidden
          className="shrink-0"
          style={{ width: Math.min(summary.depth, 8) * 7 }}
        />
      )}
      {orderControl && <GanttOrderHandle {...orderControl} />}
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
      <button
        type="button"
        aria-haspopup="dialog"
        data-gantt-task-title=""
        title={`${task.task_code} ${task.title}`}
        className="min-w-0 flex-1 rounded-sm px-1 py-1 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
        onClick={(event) => onOpenDetail(task.id, event.currentTarget)}
      >
        <span className="block truncate text-sm font-medium">{task.title}</span>
        <span className="sr-only"> {task.task_code}</span>
      </button>
      {addChild}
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
        />
      ) : null}
    </div>
  );
}
