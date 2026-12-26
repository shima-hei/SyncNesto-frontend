import type { TaskRead } from "@/lib/api/generated/model";
import type { GridAddress } from "@/lib/tables/grid-geometry";
import {
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
} from "../constants/task-options";
import type { TaskFormValues } from "../types/task-form";
import {
  taskGridColumnDefinitions,
  type TaskGridColumn,
} from "./task-list-columns";
import { getTaskFormValues, toTaskUpdate } from "./task-mappers";

type Option = { value: string; label: string };
type Cell = { address: GridAddress<number, TaskGridColumn>; value: string };
type EditableField = keyof Pick<
  TaskFormValues,
  | "title"
  | "status"
  | "assigneeId"
  | "startDate"
  | "dueDate"
  | "phaseAssignment"
  | "priority"
  | "progressPercent"
  | "taskType"
>;

const fields: Partial<Record<TaskGridColumn, EditableField>> = {
  title: "title",
  status: "status",
  assignee: "assigneeId",
  start: "startDate",
  due: "dueDate",
  phase: "phaseAssignment",
  priority: "priority",
  progress: "progressPercent",
  type: "taskType",
};

const nullableColumns = new Set<TaskGridColumn>(["assignee", "start", "due"]);

function readChoice(
  input: string,
  options: readonly Option[],
  idValue?: string,
) {
  const matches = options.filter(
    ({ value, label }) =>
      input === value || input === label || idValue === value,
  );
  return matches.length === 1 ? matches[0] : undefined;
}

function parseCell(
  column: TaskGridColumn,
  value: string,
  options: {
    assignees: readonly Option[];
    taskTypes: readonly Option[];
    phases: readonly Option[];
  },
):
  | { value: string; label?: string; error?: never }
  | { error: string; value?: never; label?: never } {
  switch (column) {
    case "title":
      return value.length <= 255
        ? { value }
        : { error: "名称は255文字までです。" };
    case "start":
    case "due": {
      const date = new Date(value);
      if (
        /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        !value.startsWith("0000") &&
        Number.isFinite(date.getTime()) &&
        date.toISOString().startsWith(`${value}T`)
      )
        return { value };
      return { error: "実在する日付を YYYY-MM-DD で入力してください。" };
    }
    case "progress": {
      const progress = value.replace(/%$/, "").trim();
      return /^\d+$/.test(progress) && Number(progress) <= 100
        ? { value: String(Number(progress)), label: `${Number(progress)}%` }
        : { error: "進捗率は0〜100の整数で入力してください。" };
    }
    case "phase":
      return (
        readChoice(value, options.phases, `phase:${value}`) ?? {
          error: "今使える工程を名前またはIDで一意に指定してください。",
        }
      );
    case "status":
    case "priority":
    case "assignee":
    case "type": {
      const choices = {
        status: TASK_STATUS_OPTIONS,
        priority: TASK_PRIORITY_OPTIONS,
        assignee: options.assignees,
        type: options.taskTypes,
      }[column];
      if (column === "assignee" && value === "未割り当て") return { value: "" };
      return (
        readChoice(value, choices) ?? {
          error: "候補を名前またはIDで一意に指定してください。",
        }
      );
    }
    default:
      return { error: "貼り付けで更新できない列です。" };
  }
}

export function planTaskListPaste({
  cells,
  tasks,
  before,
  blankMode,
  assignees,
  taskTypes,
  phases = [],
}: {
  cells: Cell[];
  tasks: ReadonlyMap<number, TaskRead>;
  before: (address: Cell["address"]) => string;
  blankMode: "keep" | "clear";
  assignees: readonly Option[];
  taskTypes: readonly Option[];
  phases?: readonly Option[];
}) {
  const groups = new Map<
    number,
    { task: TaskRead; values: TaskFormValues; progressProvided: boolean }
  >();
  const problems: string[] = [];
  const rows = cells.flatMap(({ address, value }) => {
    const { id, column } = address;
    const task = tasks.get(id);
    const input = value.trim();
    const item = {
      key: `${id}:${column}`,
      label: `${task?.task_code ?? `#${id}`} · ${taskGridColumnDefinitions[column].label}`,
      before: before(address),
      after: input,
    };
    if (!input && blankMode === "keep")
      return [{ ...item, after: "変更なし（空欄）" }];
    const field = fields[column];
    const result: ReturnType<typeof parseCell> =
      !task || !field
        ? { error: "貼り付けで更新できない行または列です。" }
        : input || column === "phase"
          ? parseCell(column, input || "unclassified", {
              assignees,
              taskTypes,
              phases,
            })
          : nullableColumns.has(column)
            ? { value: "" }
            : { error: "この項目は空欄にできません。" };
    if (result.error || !task || !field || result.value === undefined) {
      problems.push(item.label);
      return [{ ...item, error: result.error }];
    }
    const group = groups.get(id) ?? {
      task,
      values: getTaskFormValues(task),
      progressProvided: false,
    };
    const sameValue = group.values[field] === result.value;
    group.values[field] = result.value;
    group.progressProvided ||= column === "progress";
    groups.set(id, group);
    return [
      {
        ...item,
        after: sameValue
          ? "変更なし"
          : (result.label ?? (input && result.value ? result.value : "解除")),
      },
    ];
  });

  const changes = [];
  for (const { task, values, progressProvided } of groups.values()) {
    const writeStatus = values.status !== task.status;
    const writeProgress =
      Number(values.progressPercent) !== task.progress_percent;
    if (values.status === "done" && (writeStatus || writeProgress)) {
      if (writeStatus && !progressProvided) {
        if (values.progressPercent !== "100") {
          rows.push({
            key: `${task.id}:progress-automatic`,
            label: `${task.task_code} · 進捗率（完了時）`,
            before: `${task.progress_percent}%`,
            after: "100%",
          });
        }
        values.progressPercent = "100";
      } else if (values.progressPercent !== "100") {
        problems.push(`${task.task_code} の完了には進捗率100%が必要です。`);
      }
    }
    if (cells.length > 1 && writeStatus && values.status === "returned")
      problems.push(
        `${task.task_code} の差し戻しは、個別編集で理由を指定してください。`,
      );
    if (
      (values.startDate !== (task.start_date ?? "") ||
        values.dueDate !== (task.due_date ?? "")) &&
      values.startDate &&
      values.dueDate &&
      values.startDate > values.dueDate
    )
      problems.push(`${task.task_code} の開始日が終了予定日より後です。`);

    const data = toTaskUpdate(values, task.version, task);
    if (Object.keys(data).length > 1) changes.push({ task, values, data });
  }
  return { rows, changes, problems };
}
