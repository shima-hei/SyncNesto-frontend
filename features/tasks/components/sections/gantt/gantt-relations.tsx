import { type TasksGanttSectionProps } from "./gantt-section-props";
import { type useGanttTasks, type useGanttReveal } from "./gantt-hierarchy";

import { type useGanttViewport, type ChartOrigin } from "./gantt-window";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type {
  GanttResponse,
  TaskDependencyRead,
  TaskRead,
} from "@/lib/api/generated/model";
import { toCalendarDateInput } from "@/lib/format/date";
import { getPlanningPhaseKey } from "../../../lib/planning-phases";
import { getTodayGanttRange } from "../../../lib/gantt-range-controls";
import { getGanttDependencyWarnings } from "../../../lib/gantt-dependency-warnings";
import {
  type DateRange,
  type GanttDisplayUnit,
  getDateRange,
  getGanttDisplayRange,
  getInclusiveDays,
} from "../../../lib/gantt-timeline";
import { ganttDateLabel } from "../../../lib/gantt-display";

const EMPTY_DEPENDENCIES: GanttResponse["dependencies"] = [];

export function useGanttDependencies(
  view: ReturnType<typeof useGanttViewport>,
  props: TasksGanttSectionProps,
  model: ReturnType<typeof useGanttTasks>,
  reveal: ReturnType<typeof useGanttReveal>,
) {
  const { readOrigin, restoreOrigin, containsTarget } = view;
  const {
    gantt,
    dependencyTasks,
    visibilityScope,
    displayUnit,
    displayStart,
    displayEnd,
    onRangeChange,
  } = props;
  const {
    incoming,
    savedRecent,
    planningRows,
    withDraft,
    tasks,
    normallyVisible,
    hierarchyById,
    datedTasks,
    milestones,
  } = model;
  const { collapsed, collapsedGroups } = reveal;
  const [dependencyEdgeId, setDependencyEdgeId] = useState<number>();
  const [dependencyReveals, setDependencyReveals] = useState<readonly number[]>(
    [],
  );
  const [dependencyLocation, setDependencyLocation] = useState<{
    id: number;
    date?: string | null;
  }>();
  const [dependencyRange, setDependencyRange] = useState<{
    scope: string;
    unit: GanttDisplayUnit;
    range: DateRange;
  }>();
  const dependencyOrigin = useRef<ChartOrigin>(null);

  const [dragRange, setDragRange] = useState<DateRange | null>(null);

  const activateDependency = (id: number, trigger?: HTMLElement) => {
    if (!dependencyOrigin.current)
      dependencyOrigin.current = readOrigin(trigger);

    setDependencyEdgeId(id);
  };
  const clearDependency = useCallback(
    (restore: boolean) => {
      const origin = dependencyOrigin.current;
      dependencyOrigin.current = null;
      setDependencyEdgeId(undefined);
      setDependencyReveals([]);
      setDependencyLocation(undefined);
      setDependencyRange(undefined);
      if (restore && origin) {
        restoreOrigin(origin);
      }
    },
    [restoreOrigin],
  );
  useEffect(() => {
    if (dependencyEdgeId === undefined) return;
    const dismiss = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        event.key !== "Escape" ||
        event.isComposing ||
        !(target instanceof Element) ||
        !containsTarget(target) ||
        target.closest('[role="dialog"], [role="menu"]')
      )
        return;
      event.preventDefault();
      clearDependency(true);
    };
    document.addEventListener("keydown", dismiss, true);
    return () => document.removeEventListener("keydown", dismiss, true);
  }, [containsTarget, clearDependency, dependencyEdgeId]);

  const hasDependencyOrigin = () => dependencyOrigin.current !== null;
  const dependencies = gantt?.dependencies ?? EMPTY_DEPENDENCIES;
  const dependenciesByTask = useMemo(() => {
    const result = new Map<number, TaskDependencyRead[]>();
    for (const edge of dependencies) {
      for (const id of [edge.predecessor_task_id, edge.successor_task_id]) {
        const entries = result.get(id);
        if (entries) entries.push(edge);
        else result.set(id, [edge]);
      }
    }
    return result;
  }, [dependencies]);
  const inspectedEdge = dependencies.find(
    (edge) => edge.id === dependencyEdgeId,
  );
  const inspectedTaskIds = useMemo(
    () =>
      inspectedEdge
        ? new Set([
            inspectedEdge.predecessor_task_id,
            inspectedEdge.successor_task_id,
          ])
        : undefined,
    [inspectedEdge],
  );
  const dependencySnapshot = useMemo(() => {
    const snapshot = new Map(dependencyTasks?.map((task) => [task.id, task]));
    for (const task of incoming) {
      const previous = snapshot.get(task.id);
      if (!previous || previous.version <= task.version)
        snapshot.set(task.id, task);
    }
    const saved = savedRecent && snapshot.get(savedRecent.id);
    if (savedRecent && saved && saved.version < savedRecent.version)
      snapshot.set(savedRecent.id, savedRecent);
    for (const row of Object.values(planningRows)) {
      const task = snapshot.get(row.baseline.id);
      if (task) snapshot.set(task.id, withDraft(task));
    }
    return snapshot;
  }, [dependencyTasks, incoming, savedRecent, planningRows, withDraft]);
  const dependencyWarnings = useMemo(
    () => getGanttDependencyWarnings(dependencySnapshot.values(), dependencies),
    [dependencySnapshot, dependencies],
  );

  const focusLayout = useMemo(() => {
    if (!inspectedTaskIds) return { tasks, collapsed, collapsedGroups };
    const shown = [...tasks];
    const visible = new Set(normallyVisible);
    const openTasks = new Set(collapsed);
    const openGroups = new Set(collapsedGroups);
    for (const endpoint of inspectedTaskIds) {
      if (!visible.has(endpoint) && !dependencyReveals.includes(endpoint))
        continue;
      const visited = new Set<number>();
      let item = dependencySnapshot.get(endpoint);
      while (item && !visited.has(item.id)) {
        visited.add(item.id);
        if (!visible.has(item.id)) {
          shown.push(item);
          visible.add(item.id);
        }
        openGroups.delete(getPlanningPhaseKey(item));
        if (item.id !== endpoint) openTasks.delete(item.id);
        item = item.parent_task_id
          ? (dependencySnapshot.get(item.parent_task_id) ??
            hierarchyById.get(item.parent_task_id))
          : undefined;
      }
    }
    return { tasks: shown, collapsed: openTasks, collapsedGroups: openGroups };
  }, [
    tasks,
    collapsed,
    collapsedGroups,
    inspectedTaskIds,
    dependencyReveals,
    dependencySnapshot,
    hierarchyById,
    normallyVisible,
  ]);

  const rangeContextChanged =
    dependencyRange &&
    (dependencyRange.scope !== visibilityScope ||
      dependencyRange.unit !== displayUnit);
  if (rangeContextChanged) setDependencyRange(undefined);
  const temporaryRange = rangeContextChanged
    ? undefined
    : dependencyRange?.range;
  const range = useMemo(
    () =>
      dragRange ??
      temporaryRange ??
      getGanttDisplayRange(
        getDateRange(datedTasks, milestones),
        displayStart,
        displayEnd,
        getTodayGanttRange(displayUnit),
      ),
    [
      dragRange,
      temporaryRange,
      datedTasks,
      milestones,
      displayStart,
      displayEnd,
      displayUnit,
    ],
  );
  const rangeFromDate = (date: string) => {
    const start = new Date(date);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + getInclusiveDays(range) - 1);
    return { start, end };
  };
  const jumpToDate = (date: string) => {
    const next = rangeFromDate(date);
    setDependencyRange(undefined);
    onRangeChange({ startDate: date, endDate: toCalendarDateInput(next.end) });
  };
  const locateDependencyTask = (task: TaskRead, date?: string | null) => {
    if (!normallyVisible.has(task.id))
      setDependencyReveals((current) =>
        current.includes(task.id) ? current : [...current, task.id],
      );
    if (date && (new Date(date) < range.start || new Date(date) > range.end))
      setDependencyRange({
        scope: visibilityScope,
        unit: displayUnit,
        range: rangeFromDate(date),
      });
    setDependencyLocation({ id: task.id, date });
  };

  const visibleById = useMemo(
    () => new Map(focusLayout.tasks.map((task) => [task.id, task])),
    [focusLayout.tasks],
  );
  const dependencyBanner = (
    <>
      {" "}
      {inspectedEdge && (
        <div
          className="flex items-center justify-between gap-2 rounded-sm bg-primary/10 px-2 text-xs"
          data-gantt-dependency-focus=""
        >
          <span>
            依存関係を確認中 ·{" "}
            {dependencySnapshot.get(inspectedEdge.predecessor_task_id)
              ?.task_code ?? "先行"}{" "}
            →{" "}
            {dependencySnapshot.get(inspectedEdge.successor_task_id)
              ?.task_code ?? "後続"}
            {temporaryRange && (
              <>
                {" · 一時表示 "}
                {ganttDateLabel(toCalendarDateInput(temporaryRange.start))}〜
                {ganttDateLabel(toCalendarDateInput(temporaryRange.end))}
              </>
            )}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => clearDependency(true)}
          >
            強調を解除
          </Button>
        </div>
      )}
    </>
  );
  return {
    range,
    locateDependencyTask,
    activateDependency,
    clearDependency,
    hasDependencyOrigin,
    dependenciesByTask,
    dependencySnapshot,
    inspectedEdge,
    focusLayout,
    inspectedTaskIds,
    dependencyLocation,
    setDependencyLocation,
    visibleById,
    dragRange,
    setDragRange,
    dependencies,
    dependencyWarnings,
    jumpToDate,
    dependencyBanner,
  } as const;
}
