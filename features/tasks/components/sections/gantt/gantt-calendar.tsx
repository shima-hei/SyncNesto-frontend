import { type TasksGanttSectionProps } from "./gantt-section-props";
import { type useGanttTasks } from "./gantt-hierarchy";
import { type useGanttDependencies } from "./gantt-relations";

import { type useGanttInspector } from "./gantt-detail";
import {
  type useGanttViewport,
  type useGanttRowNavigation,
} from "./gantt-window";

import { type useGanttSheet } from "./gantt-columns";
import { type useGanttEditing } from "./gantt-grid-editing";

import { useMemo, useState } from "react";
import type { CalendarEventRead } from "@/lib/api/generated/model";
import {
  useListAssumptionsProjectsProjectIdGanttAssumptionsGet,
  useListEventsProjectsProjectIdGanttEventsGet,
} from "@/lib/api/generated/project-schedule/project-schedule";
import { toCalendarDate, toCalendarDateInput } from "@/lib/format/date";
import {
  GanttMilestoneLines,
  TodayLine,
  WeekendBands,
} from "../../gantt/gantt-timeline-overlays";
import {
  getDateColumnStyle,
  getInclusiveDays,
  getTimelineWidth,
} from "../../../lib/gantt-timeline";
import {
  CalendarEventDialog,
  type CalendarEditorTarget,
} from "../../gantt/gantt-calendar";
import { isOverdueAssumption } from "../../gantt/gantt-assumptions";
import { GanttDependencyLines } from "../../gantt/gantt-dependency-lines";

const EMPTY_EVENTS: CalendarEventRead[] = [];

export function useGanttCalendar(
  view: ReturnType<typeof useGanttViewport>,
  props: TasksGanttSectionProps,
  links: ReturnType<typeof useGanttDependencies>,
  model: ReturnType<typeof useGanttTasks>,
) {
  const { user } = view;
  const { projectId, isLoading, displayUnit } = props;
  const { range } = links;
  const { milestones } = model;
  const [calendarTarget, setCalendarTarget] = useState<CalendarEditorTarget>();

  const internal = user?.user_type === "internal";

  const eventsQuery = useListEventsProjectsProjectIdGanttEventsGet(
    projectId,
    {
      start: toCalendarDateInput(range.start),
      end: toCalendarDateInput(range.end),
    },
    { query: { enabled: internal && !isLoading, retry: false } },
  );
  const events = eventsQuery.data ?? EMPTY_EVENTS;
  const assumptions = useListAssumptionsProjectsProjectIdGanttAssumptionsGet(
    projectId,
    { query: { enabled: internal && !isLoading, retry: false } },
  );
  const today = toCalendarDateInput(toCalendarDate(new Date()));
  const affectedIds = new Set(
    (assumptions.data ?? [])
      .filter((item) => isOverdueAssumption(item, today))
      .flatMap((item) => item.task_ids ?? []),
  );
  const visibleMilestones = useMemo(
    () =>
      milestones.filter((milestone) => {
        const date = new Date(milestone.target_date);
        return date >= range.start && date <= range.end;
      }),
    [milestones, range],
  );

  const timelineWidth = getTimelineWidth(range, displayUnit);
  const ganttGridStyle = {
    gridTemplateColumns: `var(--gantt-task-width) minmax(${timelineWidth}px, 1fr)`,
  };
  const calendarDialog = (
    <>
      {" "}
      {calendarTarget && (
        <CalendarEventDialog
          projectId={projectId}
          target={calendarTarget}
          onClose={() => setCalendarTarget(undefined)}
        />
      )}
    </>
  );
  return {
    internal,
    setCalendarTarget,
    eventsQuery,
    ganttGridStyle,
    visibleMilestones,
    events,
    timelineWidth,
    affectedIds,
    calendarDialog,
  } as const;
}

export function renderTimelineLayers(
  windowing: ReturnType<typeof useGanttRowNavigation>,
  calendar: ReturnType<typeof useGanttCalendar>,
  links: ReturnType<typeof useGanttDependencies>,
  sheet: ReturnType<typeof useGanttSheet>,
  model: ReturnType<typeof useGanttTasks>,
  editing: ReturnType<typeof useGanttEditing>,
  detail: ReturnType<typeof useGanttInspector>,
) {
  const { taskPositions, totalHeight } = windowing;
  const { timelineWidth, events, visibleMilestones } = calendar;
  const { range, dependencySnapshot, dependencies, inspectedEdge } = links;
  const { showParentOwn } = sheet;
  const { parentTaskIds } = model;
  const { selection } = editing;
  const { selectedTaskId, finishInspectorIntent, requestInspector } = detail;
  const layers = (
    <>
      {" "}
      <GanttDependencyLines
        rows={taskPositions}
        width={timelineWidth}
        height={totalHeight}
        range={range}
        tasks={dependencySnapshot}
        edges={dependencies}
        hiddenParentPlans={showParentOwn ? undefined : parentTaskIds}
        selectedTaskIds={selection.checked}
        focusedEdgeId={inspectedEdge?.id}
        onInspect={(edge) => {
          const id = taskPositions.has(edge.predecessor_task_id)
            ? edge.predecessor_task_id
            : edge.successor_task_id;
          const intent = {
            kind: "task",
            id,
            field: "dependencies",
            dependencyId: edge.id,
          } as const;
          if (selectedTaskId === id) finishInspectorIntent(intent);
          else requestInspector(intent);
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 border-b"
        style={{
          left: "var(--gantt-task-width)",
          backgroundImage:
            "linear-gradient(to right, var(--border) 1px, transparent 1px)",
          backgroundSize: `calc(100% / ${getInclusiveDays(range)}) 100%`,
        }}
      >
        <WeekendBands range={range} />
        {[
          ...new Set(
            events.flatMap((event) =>
              event.kind === "holiday" ? [event.event_date] : [],
            ),
          ),
        ].map((day) => (
          <div
            key={day}
            className="absolute inset-y-0 bg-primary/10"
            style={getDateColumnStyle(day, range)}
          />
        ))}
        <GanttMilestoneLines milestones={visibleMilestones} range={range} />
        <TodayLine range={range} />
      </div>
    </>
  );
  return { layers } as const;
}
