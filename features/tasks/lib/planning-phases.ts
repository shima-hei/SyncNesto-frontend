import type { PhaseRead, TaskRead } from "@/lib/api/generated/model";
import { sumMeasure, type MeasureTotal } from "./effort-workspace";

export type GanttTaskNode = { task: TaskRead; children: GanttTaskNode[] };

const summaryByTask = new WeakMap<
  TaskRead,
  { summary: GanttTaskSummary; children: GanttTaskSummary[] }
>();

export function includeGanttAncestors(
  matched: TaskRead[],
  available: TaskRead[],
): TaskRead[] {
  const byId = new Map(available.map((task) => [task.id, task]));
  const visible = new Set<number>();
  for (const task of matched) {
    let current: TaskRead | undefined = task;
    while (current && !visible.has(current.id)) {
      visible.add(current.id);
      current = byId.get(current.parent_task_id ?? -1);
    }
  }
  return available.filter((task) => visible.has(task.id));
}

export function summarizeGanttTree(tasks: TaskRead[]) {
  const summaries = new Map<number, GanttTaskSummary>();
  function visit(node: GanttTaskNode, number: string, depth: number) {
    const { task } = node;
    const children = node.children.map((child, index) =>
      visit(child, `${number}.${index + 1}`, depth + 1),
    );
    const cached = summaryByTask.get(task);
    if (
      cached?.summary.number === number &&
      cached.summary.depth === depth &&
      cached.children.length === children.length &&
      cached.children.every((child, index) => child === children[index])
    ) {
      summaries.set(task.id, cached.summary);
      return cached.summary;
    }
    const summary: GanttTaskSummary = {
      number,
      depth,
      count: 1,
      done: Number(task.status === "done"),
      undated: Number(!task.start_date || !task.due_date),
      start: task.start_date ?? task.due_date ?? null,
      end: task.due_date ?? task.start_date ?? null,
      estimate: sumMeasure([task], "estimated"),
    };
    for (const next of children) {
      summary.count += next.count;
      summary.done += next.done;
      summary.undated += next.undated;
      summary.estimate.minutes += next.estimate.minutes;
      summary.estimate.entered += next.estimate.entered;
      summary.estimate.missing += next.estimate.missing;
      summary.estimate.unreviewed += next.estimate.unreviewed;
      if (next.start && (!summary.start || next.start < summary.start))
        summary.start = next.start;
      if (next.end && (!summary.end || next.end > summary.end))
        summary.end = next.end;
    }
    summaries.set(task.id, summary);
    summaryByTask.set(task, { summary, children });
    return summary;
  }
  getGanttTaskTree(tasks).forEach((node, index) =>
    visit(node, String(index + 1), 0),
  );
  return summaries;
}

export type GanttTaskSummary = {
  number: string;
  depth: number;
  count: number;
  done: number;
  undated: number;
  start: string | null;
  end: string | null;
  estimate: MeasureTotal;
};

export function getGanttTaskTree(tasks: TaskRead[]): GanttTaskNode[] {
  const nodes = new Map(
    tasks.map((task) => [task.id, { task, children: [] as GanttTaskNode[] }]),
  );
  const roots: GanttTaskNode[] = [];
  for (const node of nodes.values()) {
    const parent = nodes.get(node.task.parent_task_id ?? -1);
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}

export function getPlanningPhaseKey(task: TaskRead) {
  if (task.phase_scope === "phase" && task.phase_id)
    return `phase:${task.phase_id}`;
  return task.phase_scope === "shared" ? "shared" : "unclassified";
}

export function getPlanningPhaseLabels(phases: PhaseRead[]) {
  return new Map([
    ...phases.map((phase): [string, string] => [
      `phase:${phase.id}`,
      `${phase.name}${phase.archived_at ? "（アーカイブ済み）" : ""}`,
    ]),
    ["shared", "共通作業"],
    ["unclassified", "未分類"],
  ]);
}

export const isUnscheduledTask = (task: TaskRead) =>
  !task.start_date && !task.due_date;

export function selectGanttPhaseRows(
  tasks: TaskRead[],
  unscheduledLimit: number,
  revealedTaskId?: number,
  pinnedTaskIds?: ReadonlySet<number>,
) {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const shownIds = new Set<number>();
  let unscheduled = 0;
  for (const task of tasks) {
    if (
      isUnscheduledTask(task) &&
      task.id !== revealedTaskId &&
      !pinnedTaskIds?.has(task.id)
    ) {
      if (unscheduled >= unscheduledLimit) continue;
      unscheduled++;
    }
    let current: TaskRead | undefined = task;
    while (current && !shownIds.has(current.id)) {
      shownIds.add(current.id);
      current = byId.get(current.parent_task_id ?? -1);
    }
  }
  return {
    shown: tasks.filter((task) => shownIds.has(task.id)),
    remaining: tasks.length - shownIds.size,
  };
}

export function groupPlanningTasks(
  tasks: TaskRead[],
  phases: PhaseRead[],
  includeEmptyPhases = false,
  phaseKey = getPlanningPhaseKey,
) {
  const labels = getPlanningPhaseLabels(phases);
  const groups = new Map<string, TaskRead[]>();
  if (includeEmptyPhases) {
    for (const phase of phases) {
      if (!phase.archived_at) groups.set(`phase:${phase.id}`, []);
    }
  }
  for (const task of tasks) {
    const key = phaseKey(task);
    const rows = groups.get(key);
    if (rows) rows.push(task);
    else groups.set(key, [task]);
    if (!labels.has(key)) labels.set(key, `工程 #${task.phase_id}`);
  }
  return Array.from(labels).flatMap(([key, label]) => {
    const tasks = groups.get(key);
    return tasks ? [{ key, label, tasks }] : [];
  });
}
