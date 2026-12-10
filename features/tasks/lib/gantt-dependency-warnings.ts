import type { TaskDependencyRead, TaskRead } from "@/lib/api/generated/model";
import { toCalendarDateInput } from "@/lib/format/date";

type DependencyTask = Pick<
  TaskRead,
  "id" | "task_code" | "title" | "start_date" | "due_date"
>;

export type GanttDependencyWarning = {
  id: number;
  predecessor: DependencyTask;
  successor: DependencyTask;
  earliestStart: string;
  lagDays: number;
};

export function getGanttDependencyTiming(
  dependency: TaskDependencyRead,
  predecessor?: DependencyTask,
  successor?: DependencyTask,
) {
  if (dependency.dependency_type !== "finish_to_start")
    return { reason: "この依存種別の開始可能日は表示できません。" };
  if (!predecessor?.due_date || !successor?.start_date)
    return { reason: "先行の終了予定日と後続の開始予定日が必要です。" };
  const earliest = new Date(predecessor.due_date);
  // 終了予定日の翌日にラグを加える。
  earliest.setUTCDate(earliest.getUTCDate() + 1 + dependency.lag_days);
  const earliestStart = toCalendarDateInput(earliest);
  return { earliestStart, isLate: successor.start_date < earliestStart };
}

const warningsByDependency = new WeakMap<
  TaskDependencyRead,
  {
    predecessor: DependencyTask;
    successor: DependencyTask;
    warning?: GanttDependencyWarning;
  }
>();

function getWarning(
  dependency: TaskDependencyRead,
  predecessor: DependencyTask,
  successor: DependencyTask,
) {
  const cached = warningsByDependency.get(dependency);
  if (cached?.predecessor === predecessor && cached.successor === successor)
    return cached.warning;
  const timing = getGanttDependencyTiming(dependency, predecessor, successor);
  const warning =
    timing.isLate && timing.earliestStart
      ? {
          id: dependency.id,
          predecessor,
          successor,
          earliestStart: timing.earliestStart,
          lagDays: dependency.lag_days,
        }
      : undefined;
  warningsByDependency.set(dependency, { predecessor, successor, warning });
  return warning;
}

export function getGanttDependencyWarnings(
  tasks: Iterable<DependencyTask>,
  dependencies: readonly TaskDependencyRead[],
) {
  const tasksById = new Map(Array.from(tasks, (task) => [task.id, task]));
  const warningsByTask = new Map<number, GanttDependencyWarning[]>();

  for (const dependency of dependencies) {
    if (dependency.dependency_type !== "finish_to_start") continue;

    const predecessor = tasksById.get(dependency.predecessor_task_id);
    const successor = tasksById.get(dependency.successor_task_id);
    if (!predecessor?.due_date || !successor?.start_date) continue;

    const warning = getWarning(dependency, predecessor, successor);
    if (!warning) continue;
    for (const taskId of [predecessor.id, successor.id]) {
      const warnings = warningsByTask.get(taskId);
      if (warnings) warnings.push(warning);
      else warningsByTask.set(taskId, [warning]);
    }
  }

  return warningsByTask;
}
