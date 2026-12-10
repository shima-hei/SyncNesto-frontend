"use client";

import { memo, useRef } from "react";

import type {
  CalendarEventRead,
  MilestoneRead,
  TaskRead,
} from "@/lib/api/generated/model";
import { toCalendarDateInput } from "@/lib/format/date";
import { cn } from "@/lib/utils";

import {
  type DateRange,
  type GanttDisplayUnit,
  type GanttGridStyle,
  getClientDate,
  getDateCells,
  getGanttPeriodHeaders,
  getInclusiveDays,
  getTimelineWidth,
} from "../../lib/gantt-timeline";
import {
  getDraggedUnscheduledTaskId,
  hasDraggedUnscheduledTask,
} from "../../lib/task-gantt-dnd";
import {
  DropDateHighlight,
  GanttMilestoneLines,
  TodayLine,
  WeekendBands,
} from "./gantt-timeline-overlays";
import { GanttCalendarBand, type CalendarEditorTarget } from "./gantt-calendar";

export function GanttUnscheduledDropLane({
  tasks,
  range,
  gridStyle,
  milestones,
  isDragging,
  highlightedDropDate,
  onDropTask,
  onDropDateHover,
  onDropDateClear,
}: {
  tasks: TaskRead[];
  range: DateRange;
  gridStyle: GanttGridStyle;
  milestones: MilestoneRead[];
  isDragging: boolean;
  highlightedDropDate: string | null;
  onDropTask: (task: TaskRead, dropDate: Date) => Promise<unknown>;
  onDropDateHover: (date: string | null) => void;
  onDropDateClear: () => void;
}) {
  return (
    <div className="grid border-b bg-muted/10" style={gridStyle}>
      <div className="sticky left-0 z-10 border-r bg-muted/10 px-3 py-2 text-xs text-muted-foreground">
        未日程タスクをドロップ
      </div>
      <GanttDroppableTimeline
        className={cn("py-3", isDragging && "bg-primary/5")}
        tasks={tasks}
        range={range}
        highlightedDropDate={highlightedDropDate}
        isDropEnabled
        onDropTask={onDropTask}
        onDropDateHover={onDropDateHover}
        onDropDateClear={onDropDateClear}
      >
        <WeekendBands range={range} />
        <GanttMilestoneLines milestones={milestones} range={range} />
        <div className="absolute inset-x-0 top-1/2 h-px border-t border-dashed border-primary/50" />
        <TodayLine range={range} />
        <p className="relative text-center text-xs text-muted-foreground">
          Sheet からここへドラッグ
        </p>
      </GanttDroppableTimeline>
    </div>
  );
}

export function GanttDroppableTimeline({
  children,
  className,
  tasks,
  range,
  highlightedDropDate,
  isDropEnabled,
  onDropTask,
  onDropDateHover,
  onDropDateClear,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
}: {
  children: React.ReactNode;
  className?: string;
  tasks: TaskRead[];
  range: DateRange;
  highlightedDropDate?: string | null;
  isDropEnabled: boolean;
  onDropTask: (task: TaskRead, dropDate: Date) => Promise<unknown>;
  onDropDateHover?: (date: string | null) => void;
  onDropDateClear?: () => void;
  onPointerMove?: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerUp?: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerCancel?: (event: React.PointerEvent<HTMLDivElement>) => void;
}) {
  const timelineRef = useRef<HTMLDivElement | null>(null);

  return (
    <div
      ref={timelineRef}
      className={cn("relative", className)}
      onDragOver={(event) => {
        if (!isDropEnabled || !hasDraggedUnscheduledTask(event.dataTransfer)) {
          return;
        }

        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        onDropDateHover?.(
          toCalendarDateInput(
            getClientDate(event.clientX, range, timelineRef.current) ??
              range.start,
          ),
        );
      }}
      onDrop={(event) => {
        if (!isDropEnabled) {
          return;
        }

        const taskId = getDraggedUnscheduledTaskId(event.dataTransfer);
        const task = tasks.find((candidate) => candidate.id === taskId);
        const dropDate = getClientDate(
          event.clientX,
          range,
          timelineRef.current,
        );

        if (!task || !dropDate) {
          return;
        }

        event.preventDefault();
        onDropDateClear?.();
        onDropTask(task, dropDate).catch(() => undefined);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          onDropDateClear?.();
        }
      }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <DropDateHighlight date={highlightedDropDate} range={range} />
      {children}
    </div>
  );
}

export const GanttTimelineHeader = memo(function GanttTimelineHeader({
  range,
  displayUnit,
  milestones,
  events,
  onCalendarEdit,
  highlightedDropDate,
  canUpdate,
  onMilestoneSelect,
}: {
  range: DateRange;
  displayUnit: GanttDisplayUnit;
  milestones: MilestoneRead[];
  events?: CalendarEventRead[];
  onCalendarEdit?: (target: CalendarEditorTarget) => void;
  highlightedDropDate: string | null;
  canUpdate: boolean;
  onMilestoneSelect: (milestone: MilestoneRead) => void;
}) {
  const dayCount = getInclusiveDays(range);
  const showDays =
    displayUnit === "day" ||
    (displayUnit === "week" &&
      getTimelineWidth(range, displayUnit) / dayCount >= 20);
  const dates = showDays ? getDateCells(range) : [];
  const periods = getGanttPeriodHeaders(
    range,
    displayUnit === "day" ? "month" : displayUnit,
  );

  return (
    <div className="relative">
      <DropDateHighlight date={highlightedDropDate} range={range} />
      <div
        className="grid text-center"
        style={{
          gridTemplateColumns: showDays
            ? `repeat(${dayCount}, minmax(0, 1fr))`
            : periods.map(({ days }) => `minmax(0, ${days}fr)`).join(" "),
        }}
      >
        {periods.map((period) => (
          <div
            key={period.key}
            style={showDays ? { gridColumn: `span ${period.days}` } : undefined}
            className="min-w-0 truncate border-l border-border/60 px-1.5 text-left text-[11px] font-medium leading-4 text-foreground"
            title={period.label}
          >
            {period.label}
          </div>
        ))}
      </div>
      <GanttCalendarBand
        events={events ?? []}
        milestones={milestones}
        range={range}
        displayUnit={displayUnit}
        onEdit={onCalendarEdit}
        onMilestoneSelect={canUpdate ? onMilestoneSelect : undefined}
      />
      {showDays && (
        <div
          className="grid border-t text-center"
          style={{ gridTemplateColumns: `repeat(${dayCount}, minmax(0, 1fr))` }}
        >
          {dates.map((date) => {
            const className = cn(
              "min-w-0 border-l border-border/60 text-[11px] leading-3 tabular-nums",
              date.isWeekend && "bg-foreground/5",
              date.isToday && "bg-primary/10 font-semibold text-primary",
            );
            const label = (
              <time
                dateTime={date.key}
                aria-label={date.isToday ? `今日 ${date.key}` : date.key}
              >
                {date.date.getUTCDate()}
                <span className="block text-[10px]">
                  {"日月火水木金土"[date.date.getUTCDay()]}
                </span>
              </time>
            );
            return onCalendarEdit ? (
              <button
                key={date.key}
                type="button"
                tabIndex={-1}
                className={cn(className, "hover:bg-accent")}
                title={`${date.key}の予定を追加`}
                onClick={() => onCalendarEdit({ date: date.key })}
              >
                {label}
              </button>
            ) : (
              <span key={date.key} title={date.key} className={className}>
                {label}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
});
