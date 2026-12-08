import type { PhaseListItem, TaskRead } from "@/lib/api/generated/model";
import {
  getGanttTaskTree,
  getPlanningPhaseKey,
  groupPlanningTasks,
  selectGanttPhaseRows,
  type GanttTaskNode,
} from "./planning-phases";

const INITIAL_UNSCHEDULED_ROWS = 3;

export type GanttTaskCreateTarget = {
  label: string;
  phaseAssignment: string;
  parentTaskId?: number;
  parentCode?: string;
};

export type InlineGanttCreateTarget = GanttTaskCreateTarget & {
  anchorId: number;
};

export function buildGanttRows({
  tasks,
  phases,
  collapsed,
  collapsedGroups,
  unscheduledLimits,
  rootPhaseKey,
  selectedAnchorId,
  inlineCreate,
}: {
  tasks: TaskRead[];
  phases: PhaseListItem[];
  collapsed: ReadonlySet<number>;
  collapsedGroups: ReadonlySet<string>;
  unscheduledLimits: Record<string, number>;
  rootPhaseKey: (task: TaskRead) => string;
  selectedAnchorId?: number;
  inlineCreate?: InlineGanttCreateTarget;
}) {
  const visibleById = new Map(tasks.map((task) => [task.id, task]));
  const displayedTasks = tasks.filter((task) => {
    let parentId = task.parent_task_id;
    const visited = new Set([task.id]);
    while (parentId && !visited.has(parentId)) {
      if (collapsed.has(parentId)) return false;
      visited.add(parentId);
      parentId = visibleById.get(parentId)?.parent_task_id;
    }
    return true;
  });
  const groups = groupPlanningTasks(displayedTasks, phases, true, rootPhaseKey);
  const layoutGroups = groups.map((group) => {
    const limit = unscheduledLimits[group.key] ?? INITIAL_UNSCHEDULED_ROWS;
    const rows = collapsedGroups.has(group.key)
      ? null
      : selectGanttPhaseRows(group.tasks, limit, selectedAnchorId, collapsed);
    return {
      group,
      limit,
      rows,
      tree: rows ? getGanttTaskTree(rows.shown) : [],
    };
  });
  type LogicalRow =
    | { kind: "group"; key: string; value: (typeof layoutGroups)[number] }
    | { kind: "task"; key: number; task: TaskRead; siblings: number[] }
    | { kind: "create"; key: "create"; target: InlineGanttCreateTarget }
    | { kind: "more"; key: string; value: (typeof layoutGroups)[number] };
  const logicalRows: LogicalRow[] = [];
  const gridRows: number[] = [];
  function flatten(nodes: GanttTaskNode[]) {
    const siblingsByPhase = new Map<string, number[]>();
    for (const { task } of nodes) {
      const phase = getPlanningPhaseKey(task);
      const ids = siblingsByPhase.get(phase) ?? [];
      ids.push(task.id);
      siblingsByPhase.set(phase, ids);
    }
    for (const { task, children } of nodes) {
      gridRows.push(task.id);
      logicalRows.push({
        kind: "task",
        key: task.id,
        task,
        siblings: siblingsByPhase.get(getPlanningPhaseKey(task)) ?? [],
      });
      flatten(children);
      if (
        inlineCreate?.anchorId === task.id &&
        (!inlineCreate.parentTaskId || !collapsed.has(task.id))
      )
        logicalRows.push({
          kind: "create",
          key: "create",
          target: inlineCreate,
        });
    }
  }
  for (const value of layoutGroups) {
    logicalRows.push({ kind: "group", key: value.group.key, value });
    flatten(value.tree);
    if (value.rows?.remaining)
      logicalRows.push({
        kind: "more",
        key: "more:" + value.group.key,
        value,
      });
  }
  return { groups, logicalRows, gridRows };
}
