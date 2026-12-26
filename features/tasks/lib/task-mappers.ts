import type {
  RequirementTaskCreate,
  TaskCreate,
  TaskRead,
  TaskUpdate,
  PhaseAssignment,
} from "@/lib/api/generated/model";

import type { TaskFormValues } from "../types/task-form";

export const defaultTaskFormValues: TaskFormValues = {
  taskCode: "",
  title: "",
  description: "",
  taskType: "other",
  status: "backlog",
  priority: "medium",
  assigneeId: "",
  reporterId: "",
  startDate: "",
  dueDate: "",
  actualStartDate: "",
  actualEndDate: "",
  progressPercent: "0",
  estimatedMinutes: "",
  actualMinutes: "",
  phaseAssignment: "unclassified",
  estimatedBasis: "own",
  actualBasis: "own",
  parentTaskId: "",
  requirementId: "",
  relationType: "implements",
  tags: "",
  sortOrder: "0",
  changeReason: "",
};

export const getTaskFormValues = (task: TaskRead): TaskFormValues => {
  return {
    taskCode: task.task_code,
    title: task.title,
    description: task.description ?? "",
    taskType: task.task_type ?? "frontend",
    status: task.status ?? "todo",
    priority: task.priority ?? "medium",
    assigneeId: toFormNumber(task.assignee_id),
    reporterId: toFormNumber(task.reporter_id),
    startDate: task.start_date ?? "",
    dueDate: task.due_date ?? "",
    actualStartDate: task.actual_start_date ?? "",
    actualEndDate: task.actual_end_date ?? "",
    progressPercent: String(task.progress_percent ?? 0),
    estimatedMinutes: toFormNumber(task.estimated_minutes),
    actualMinutes: toFormNumber(task.actual_minutes),
    phaseAssignment:
      task.phase_scope === "phase"
        ? `phase:${task.phase_id}`
        : (task.phase_scope ?? "unclassified"),
    estimatedBasis: task.estimated_basis ?? "own",
    actualBasis: task.actual_basis ?? "own",
    parentTaskId: toFormNumber(task.parent_task_id),
    requirementId: toFormNumber(task.requirements?.[0]?.id),
    relationType: task.requirements?.[0]?.relation_type ?? "implements",
    tags: toTagText(task.tags),
    sortOrder: String(task.sort_order ?? 0),
    changeReason: "",
  };
};

export const toTaskCreate = (
  values: TaskFormValues,
  registeredBy?: number,
): TaskCreate => {
  return {
    parent_task_id: toOptionalNumber(values.parentTaskId),
    ...(toOptionalString(values.taskCode)
      ? { task_code: toOptionalString(values.taskCode) }
      : {}),
    title: values.title.trim(),
    description: toOptionalString(values.description),
    task_type: values.taskType,
    status: values.status,
    priority: values.priority,
    assignee_id: toOptionalNumber(values.assigneeId),
    reporter_id: toOptionalNumber(values.reporterId) ?? registeredBy ?? null,
    start_date: toOptionalString(values.startDate),
    due_date: toOptionalString(values.dueDate),
    progress_percent: toOptionalNumber(values.progressPercent) ?? 0,
    phase_assignment: toPhaseAssignment(values.phaseAssignment),
    sort_order: toOptionalNumber(values.sortOrder) ?? 0,
    tags: toTagArray(values.tags),
    requirement_id: toOptionalNumber(values.requirementId),
    relation_type: values.relationType || "implements",
  };
};

export const toRequirementTaskCreate = (
  values: TaskFormValues,
  registeredBy?: number,
): RequirementTaskCreate => {
  return toTaskCreate(values, registeredBy);
};

export const toTaskDuplicateCreate = (
  task: TaskRead,
  registeredBy?: number,
): TaskCreate => {
  return {
    parent_task_id: task.parent_task_id ?? null,
    title: `${task.title} のコピー`,
    description: task.description ?? null,
    task_type: task.task_type ?? "frontend",
    status: "backlog",
    priority: task.priority ?? "medium",
    assignee_id: task.assignee_id ?? null,
    reporter_id: registeredBy ?? null,
    start_date: task.start_date ?? null,
    due_date: task.due_date ?? null,
    actual_start_date: null,
    actual_end_date: null,
    progress_percent: 0,
    estimated_minutes: task.estimated_minutes ?? null,
    actual_minutes: null,
    sort_order: task.sort_order ?? 0,
    tags: task.tags ?? [],
    requirement_id: null,
    relation_type: "implements",
  };
};

export const toTaskUpdate = (
  values: TaskFormValues,
  version: number,
  currentTask?: TaskRead,
): TaskUpdate => {
  const nextValues: TaskUpdate = {
    version,
    phase_assignment: toPhaseAssignment(values.phaseAssignment),
    estimated_basis: values.estimatedBasis,
    actual_basis: values.actualBasis,
    parent_task_id: toOptionalNumber(values.parentTaskId),
    task_code: values.taskCode.trim(),
    title: values.title.trim(),
    description: toOptionalString(values.description),
    task_type: values.taskType,
    status: values.status,
    priority: values.priority,
    assignee_id: toOptionalNumber(values.assigneeId),
    reporter_id: toOptionalNumber(values.reporterId),
    start_date: toOptionalString(values.startDate),
    due_date: toOptionalString(values.dueDate),
    actual_start_date: toOptionalString(values.actualStartDate),
    actual_end_date: toOptionalString(values.actualEndDate),
    progress_percent: toOptionalNumber(values.progressPercent),
    estimated_minutes: toOptionalNumber(values.estimatedMinutes),
    actual_minutes: toOptionalNumber(values.actualMinutes),
    sort_order: toOptionalNumber(values.sortOrder),
    tags: toTagArray(values.tags),
    change_reason: toOptionalString(values.changeReason),
  };

  if (!currentTask) {
    return nextValues;
  }

  const currentValues = toTaskUpdate(getTaskFormValues(currentTask), version);
  const diffValues: TaskUpdate = { version };

  TASK_UPDATE_FIELDS.forEach((field) => {
    if (!areTaskUpdateValuesEqual(nextValues[field], currentValues[field])) {
      diffValues[field] = nextValues[field] as never;
    }
  });

  if (nextValues.change_reason) {
    diffValues.change_reason = nextValues.change_reason;
  }

  return diffValues;
};

const TASK_UPDATE_FIELDS = [
  "phase_assignment",
  "estimated_basis",
  "actual_basis",
  "parent_task_id",
  "task_code",
  "title",
  "description",
  "task_type",
  "status",
  "priority",
  "assignee_id",
  "reporter_id",
  "start_date",
  "due_date",
  "actual_start_date",
  "actual_end_date",
  "progress_percent",
  "estimated_minutes",
  "actual_minutes",
  "sort_order",
  "tags",
] as const satisfies readonly (keyof TaskUpdate)[];

const areTaskUpdateValuesEqual = (
  left: TaskUpdate[(typeof TASK_UPDATE_FIELDS)[number]],
  right: TaskUpdate[(typeof TASK_UPDATE_FIELDS)[number]],
) => {
  if (
    (typeof left === "object" && left !== null) ||
    (typeof right === "object" && right !== null)
  ) {
    return JSON.stringify(left ?? []) === JSON.stringify(right ?? []);
  }

  return (left ?? null) === (right ?? null);
};

export function isTaskUpdateReflected(update: TaskUpdate, task: TaskRead) {
  const current = toTaskUpdate(getTaskFormValues(task), task.version);
  const fields = (Object.keys(update) as (keyof TaskUpdate)[]).filter(
    (field) => field !== "version" && field !== "change_reason",
  );
  return (
    task.version > update.version &&
    fields.length > 0 &&
    fields.every((field) =>
      areTaskUpdateValuesEqual(update[field], current[field]),
    )
  );
}

export const toPhaseAssignment = (value: string): PhaseAssignment =>
  value?.startsWith("phase:")
    ? { kind: "phase", phase_id: Number(value.slice(6)) }
    : { kind: value === "shared" ? "shared" : "unclassified", phase_id: null };

const toFormNumber = (value: number | null | undefined) => {
  return value === null || value === undefined ? "" : String(value);
};

const toOptionalNumber = (value: string) => {
  const trimmedValue = value.trim();

  return trimmedValue ? Number(trimmedValue) : null;
};

const toOptionalString = (value: string) => {
  const trimmedValue = value.trim();

  return trimmedValue || null;
};

const toTagText = (tags: string[] | null | undefined) => {
  return tags?.join(", ") ?? "";
};

const toTagArray = (value: string) => {
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
};

const sectionFields = {
  title: ["title"],
  description: ["description"],
  status: ["status", "progressPercent", "changeReason"],
  priority: ["priority"],
  assignee: ["assigneeId"],
  reporter: ["reporterId"],
  startDate: ["startDate"],
  dueDate: ["dueDate"],
  type: ["taskType"],
  progress: ["progressPercent"],
  properties: [
    "taskType",
    "status",
    "priority",
    "assigneeId",
    "reporterId",
    "startDate",
    "dueDate",
    "progressPercent",
    "tags",
    "parentTaskId",
    "sortOrder",
    "changeReason",
  ],
  actual: ["actualBasis", "actualMinutes", "actualStartDate", "actualEndDate"],
  estimate: ["estimatedBasis", "phaseAssignment"],
  phase: ["phaseAssignment"],
} as const satisfies Record<string, readonly (keyof TaskFormValues)[]>;

export type TaskEditSection = keyof typeof sectionFields;

// 復元・競合解決でも表示中の区画だけを更新する。
export function taskSectionValues(
  section: TaskEditSection,
  task: TaskRead,
  input: TaskFormValues,
): TaskFormValues {
  const result = getTaskFormValues(task);
  for (const key of sectionFields[section])
    Object.assign(result, { [key]: input[key] });
  return result;
}

export const getChildTaskInitialValues = (task: TaskRead) => {
  return {
    ...defaultTaskFormValues,
    parentTaskId: String(task.id),
    taskType: task.task_type ?? defaultTaskFormValues.taskType,
    priority: task.priority ?? defaultTaskFormValues.priority,
    requirementId:
      task.requirements?.length === 1 ? String(task.requirements[0].id) : "",
    relationType:
      task.requirements?.length === 1
        ? task.requirements[0].relation_type
        : defaultTaskFormValues.relationType,
  };
};
