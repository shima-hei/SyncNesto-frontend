import type { GanttPlanningChange, TaskRead } from "@/lib/api/generated/model";
import type { GridAddress, GridRange } from "@/lib/tables/grid-geometry";
import { planGridPaste } from "@/lib/tables/grid-paste";
import { toCalendarDateInput } from "@/lib/format/date";

type Column =
  | "task"
  | "phase"
  | "assignee"
  | "status"
  | "start"
  | "end"
  | "estimate"
  | "planned"
  | "actual"
  | "remaining";
type EditField =
  "start_date" | "due_date" | "estimated_minutes" | "assignee_id";
type Atom = string | number | null;

const fieldByColumn: Partial<Record<Column, EditField>> = {
  start: "start_date",
  end: "due_date",
  estimate: "estimated_minutes",
  assignee: "assignee_id",
};
const labels: Record<EditField, string> = {
  start_date: "開始日",
  due_date: "終了予定日",
  estimated_minutes: "見積（分）",
  assignee_id: "担当",
};

export function pasteGanttPlans({
  text,
  rows,
  columns,
  origin,
  range,
  getTask,
  allowEstimate,
  assigneeId,
}: {
  text: string;
  rows: readonly number[];
  columns: readonly Column[];
  origin: GridAddress<number, Column>;
  range?: GridRange<number, Column>;
  getTask: (id: number) => TaskRead | undefined;
  allowEstimate: (task: TaskRead) => boolean;
  assigneeId: (label: string) => number | undefined;
}) {
  const changes = new Map<number, GanttPlanningChange>();
  const preview = [];
  for (const { address, value } of planGridPaste(
    text,
    rows,
    columns,
    origin,
    range,
    true,
  )) {
    const task = getTask(address.id);
    const field = fieldByColumn[address.column];
    const target = task?.task_code ?? `#${address.id}`;
    if (
      !task ||
      !field ||
      (field === "estimated_minutes" && !allowEstimate(task))
    )
      throw new Error(`${target} の ${address.column} は貼り付けできません。`);
    const input = value.trim();
    let next: Atom = input || null;
    if (input && field === "estimated_minutes") {
      if (!/^\d+$/.test(input) || Number(input) > 2147483647)
        throw new Error(
          `${target} の見積には0以上の整数（分）を入力してください。`,
        );
      next = Number(input);
    } else if (input && field === "assignee_id") {
      const id = assigneeId(input);
      if (!id)
        throw new Error(
          `${target} の担当は案件の候補を一意に指定してください。`,
        );
      next = id;
    } else if (
      input &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(input) ||
        !Number.isFinite(new Date(input).getTime()) ||
        toCalendarDateInput(new Date(input)) !== input)
    ) {
      throw new Error(
        `${target} の${labels[field]}は YYYY-MM-DD で入力してください。`,
      );
    }
    if ((task[field] ?? null) === next) continue;
    const row = changes.get(task.id) ?? {
      task_id: task.id,
      version: task.version,
    };
    changes.set(task.id, { ...row, [field]: next });
    preview.push({
      key: `${task.id}:${field}`,
      label: `${target} ${labels[field]}`,
      before: String(task[field] ?? ""),
      after:
        next === null ? "解除" : field === "assignee_id" ? input : String(next),
    });
  }
  for (const [id, change] of changes) {
    const task = getTask(id);
    if (change.start_date === undefined && change.due_date === undefined)
      continue;
    const start =
      change.start_date === undefined ? task?.start_date : change.start_date;
    const end =
      change.due_date === undefined ? task?.due_date : change.due_date;
    if (start && end && start > end)
      throw new Error(`${task?.task_code} の開始日が終了予定日より後です。`);
  }
  return {
    rows: [...changes.values()],
    before: [...changes.keys()].flatMap((id) => {
      const task = getTask(id);
      return task ? [task] : [];
    }),
    preview,
  };
}
