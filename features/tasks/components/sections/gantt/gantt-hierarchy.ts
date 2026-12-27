import { type TasksGanttSectionProps } from "./gantt-section-props";
import { type useGanttDependencies } from "./gantt-relations";

import { type useGanttCreation } from "./gantt-creation";

import { type useGanttViewport } from "./gantt-window";

import {
  closedPhaseKeys,
  closedTaskIds,
} from "@/features/tasks/lib/planning-view";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useProjectViewPreference } from "@/hooks/use-project-view-preference";
import type { MilestoneRead, TaskRead } from "@/lib/api/generated/model";
import {
  getPlanningPhaseKey,
  isUnscheduledTask,
  summarizeGanttTree,
} from "../../../lib/planning-phases";
import { buildGanttRows } from "../../../lib/gantt-rows";
import { displayedPlanningValues } from "../../../hooks/use-task-planning";
import { overlayPlanningTask } from "../../../lib/task-planning";

export const EMPTY_TASKS: TaskRead[] = [];

const EMPTY_MILESTONES: MilestoneRead[] = [];

export function useGanttReveal(
  props: TasksGanttSectionProps,
  view: ReturnType<typeof useGanttViewport>,
) {
  const { projectId, visibilityScope, isLoading } = props;
  const { layoutReady, showRecent } = view;
  const { setClosedGroups, setClosedTasks, collapsedGroups, collapsed } =
    useGanttCollapse(projectId);

  const [recent, setRecent] = useState<{
    task: TaskRead;
    scope: string;
    focusRow: boolean;
  }>();

  const revealed = recent?.scope === visibilityScope ? recent : undefined;
  useEffect(() => {
    if (!revealed || isLoading || !layoutReady) return;
    const frame = requestAnimationFrame(() => {
      showRecent(revealed.task.id, revealed.focusRow);
    });
    return () => cancelAnimationFrame(frame);
  }, [showRecent, revealed, isLoading, layoutReady]);
  const revealTask = (task: TaskRead, focusRow = false) => {
    const groupKey = getPlanningPhaseKey(task);
    if (collapsedGroups.has(groupKey))
      setClosedGroups(
        [...collapsedGroups].filter((key) => key !== groupKey).join(","),
      );
    if (task.parent_task_id && collapsed.has(task.parent_task_id))
      setClosedTasks(
        [...collapsed].filter((id) => id !== task.parent_task_id).join(","),
      );
    setRecent({ task, scope: visibilityScope, focusRow });
  };

  return {
    revealed,
    setClosedTasks,
    collapsed,
    collapsedGroups,
    setClosedGroups,
    revealTask,
  } as const;
}

export function useGanttTasks(
  props: TasksGanttSectionProps,
  reveal: ReturnType<typeof useGanttReveal>,
) {
  const { gantt, planning, hierarchyTasks, rangeTasks } = props;
  const { revealed, setClosedTasks, collapsed } = reveal;
  const incoming = gantt?.tasks ?? EMPTY_TASKS;
  const recentTask = revealed?.task;
  const savedRecent = planning.lastSaved?.task;
  const pinnedTask =
    savedRecent && savedRecent.id === recentTask?.id ? savedRecent : recentTask;
  const planningRows = planning.rows;
  const withDraft = useCallback(
    (task: TaskRead) =>
      planningRows[task.id]
        ? overlayPlanningTask(
            task,
            displayedPlanningValues(planningRows[task.id], task),
          )
        : task,
    [planningRows],
  );
  const tasks = useMemo(
    () =>
      (pinnedTask && !incoming.some((task) => task.id === pinnedTask.id)
        ? [...incoming, pinnedTask]
        : incoming
      ).map(withDraft),
    [incoming, pinnedTask, withDraft],
  );
  const hierarchy = useMemo(
    () => hierarchyTasks?.map(withDraft) ?? tasks,
    [hierarchyTasks, tasks, withDraft],
  );
  const summaries = useMemo(() => summarizeGanttTree(hierarchy), [hierarchy]);
  const hierarchyById = useMemo(
    () => new Map(hierarchy.map((task) => [task.id, task])),
    [hierarchy],
  );

  const descendantsOf = (taskId: number) => {
    const children = new Map<number, number[]>();
    for (const item of hierarchy) {
      if (item.parent_task_id == null) continue;
      const ids = children.get(item.parent_task_id) ?? [];
      ids.push(item.id);
      children.set(item.parent_task_id, ids);
    }
    const seen = new Set([taskId]);
    const stack = [...(children.get(taskId) ?? [])];
    while (stack.length) {
      const next = stack.pop()!;
      if (seen.has(next)) continue;
      seen.add(next);
      stack.push(...(children.get(next) ?? []));
    }
    return [...seen];
  };

  const normallyVisible = useMemo(
    () => new Set(tasks.map(({ id }) => id)),
    [tasks],
  );

  const milestones = gantt?.milestones ?? EMPTY_MILESTONES;
  const datedTasks = useMemo(
    () =>
      (rangeTasks?.map(withDraft) ?? tasks).filter(
        (task) => !isUnscheduledTask(task),
      ),
    [rangeTasks, tasks, withDraft],
  );

  const parentTaskIds = useMemo(
    () =>
      new Set(
        hierarchy.flatMap((task) => [
          ...(task.parent_task_id == null ? [] : [task.parent_task_id]),
          ...(task.has_children ? [task.id] : []),
        ]),
      ),
    [hierarchy],
  );
  const toggleTask = (task: TaskRead) =>
    setClosedTasks(
      (collapsed.has(task.id)
        ? [...collapsed].filter((id) => id !== task.id)
        : [...collapsed, task.id]
      ).join(","),
    );

  return {
    hierarchyById,
    incoming,
    savedRecent,
    planningRows,
    withDraft,
    tasks,
    normallyVisible,
    datedTasks,
    milestones,
    parentTaskIds,
    summaries,
    descendantsOf,
    recentTask,
    toggleTask,
  } as const;
}

export function useGanttRows(
  creation: ReturnType<typeof useGanttCreation>,
  model: ReturnType<typeof useGanttTasks>,
  props: TasksGanttSectionProps,
  links: ReturnType<typeof useGanttDependencies>,
) {
  const { inlineCreate, unscheduledLimits } = creation;
  const { recentTask } = model;
  const { focusTaskId, phases, canCreate } = props;
  const { focusLayout, inspectedTaskIds } = links;
  const selectedAnchorId =
    inlineCreate?.anchorId ?? recentTask?.id ?? focusTaskId;
  const { groups, logicalRows, gridRows } = useMemo(
    () =>
      buildGanttRows({
        tasks: focusLayout.tasks,
        phases,
        collapsed: focusLayout.collapsed,
        collapsedGroups: focusLayout.collapsedGroups,
        unscheduledLimits,
        selectedAnchorId,
        inlineCreate: canCreate ? inlineCreate : undefined,
        inspectedTaskIds,
      }),
    [
      canCreate,
      focusLayout,
      inlineCreate,
      phases,
      selectedAnchorId,
      inspectedTaskIds,
      unscheduledLimits,
    ],
  );

  return { gridRows, groups, logicalRows } as const;
}

function useGanttCollapse(projectId: number) {
  const [closedGroups, setClosedGroups] = useProjectViewPreference<string>(
    projectId,
    "gantt-closed-groups",
    "",
  );
  const [closedTasks, setClosedTasks] = useProjectViewPreference<string>(
    projectId,
    "gantt-closed-tasks",
    "",
  );
  const collapsedGroups = useMemo(
    () => closedPhaseKeys(closedGroups),
    [closedGroups],
  );
  const collapsed = useMemo(() => closedTaskIds(closedTasks), [closedTasks]);

  return { setClosedGroups, setClosedTasks, collapsedGroups, collapsed };
}
