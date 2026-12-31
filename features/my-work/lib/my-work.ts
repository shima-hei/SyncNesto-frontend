import type {
  MyWorkGroupCounts,
  MyWorkItemKind,
} from "@/lib/api/generated/model";

export type WorkItem = {
  key: string;
  kind: MyWorkItemKind;
  kindLabel: string;
  code: string | null;
  title: string;
  projectId: number;
  projectName: string;
  startDate: string | null;
  dueDate: string | null;
  isStarted: boolean;
  statusLabel: string | null;
  // 自分の対応を待っている人（例：「鈴木さんが回答待ち」）。
  waitingLabel: string | null;
  href: string;
  actionLabel: string;
  // 一覧から完了と期限の変更ができるタスク・ToDoだけが持つ。
  editable: { type: "task" | "todo"; id: number; version: number } | null;
};

export const WORK_KINDS = ["task", "todo", "qa", "review"] as const;
export const WORK_KIND_LABELS: Record<MyWorkItemKind, string> = {
  task: "タスク",
  todo: "ToDo",
  qa: "Q&A",
  review: "レビュー・承認",
};

export const WORK_VIEWS = ["list", "plan", "waiting"] as const;
export type WorkView = (typeof WORK_VIEWS)[number];
export const PLAN_WEEKS = [1, 2, 4] as const;

const DAY = 86400000;
const toDay = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY;
const fromDay = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);

// 今日から期限までの日数。超過は負の数。
export const daysUntil = (dueDate: string, today: string) =>
  toDay(dueDate) - toDay(today);
export const addDays = (date: string, days: number) =>
  fromDay(toDay(date) + days);
export const weekday = (date: string) =>
  new Date(`${date}T00:00:00Z`).getUTCDay();
export const startOfWeek = (date: string) =>
  addDays(date, -((weekday(date) + 6) % 7));

type Params = Pick<URLSearchParams, "get">;

function isDate(value: string | null): value is string {
  return (
    value !== null &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    fromDay(toDay(value)) === value
  );
}

// 不正な値は既定に戻し、共有されたURLで画面が壊れないようにする。
export function readWorkState(params: Params) {
  const view = params.get("view");
  const kind = params.get("kind");
  const project = Number(params.get("project"));
  const page = Number(params.get("page"));
  const weeks = Number(params.get("weeks"));
  const start = params.get("start");
  return {
    view: WORK_VIEWS.find((value) => value === view) ?? "list",
    kind: WORK_KINDS.find((value) => value === kind),
    projectId: Number.isSafeInteger(project) && project > 0 ? project : null,
    page: Number.isSafeInteger(page) && page > 0 && page <= 10000 ? page : 1,
    weeks: PLAN_WEEKS.find((value) => value === weeks) ?? 2,
    start: isDate(start) ? startOfWeek(start) : null,
  };
}
export type WorkState = ReturnType<typeof readWorkState>;

export function workHref(params: Record<string, string | number | null>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (value !== null) query.set(key, String(value));
  const text = query.toString();
  return text ? `/my-work?${text}` : "/my-work";
}

const groups: { id: keyof MyWorkGroupCounts; label: string }[] = [
  { id: "overdue", label: "期限超過" },
  { id: "today", label: "今日" },
  { id: "soon", label: "7日以内" },
  { id: "later", label: "それ以降" },
  { id: "none", label: "期限なし" },
];

function dueGroup(dueDate: string | null, today: string) {
  if (dueDate === null) return "none";
  const days = daysUntil(dueDate, today);
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  return days <= 7 ? "soon" : "later";
}

export function groupWork<T extends { dueDate: string | null }>(
  items: T[],
  today: string,
) {
  return groups
    .map((group) => ({
      ...group,
      items: items.filter((item) => dueGroup(item.dueDate, today) === group.id),
    }))
    .filter((group) => group.items.length > 0);
}

// 予定の列（1始まり）。期間の外へ続くときは端で切り、続きがあることを返す。
export function planSpan(
  item: { startDate: string | null; dueDate: string },
  start: string,
  days: number,
) {
  const from = item.startDate ? daysUntil(item.startDate, start) : null;
  const to = daysUntil(item.dueDate, start);
  return {
    isBar: from !== null,
    column: Math.max(0, from ?? to) + 1,
    endColumn: Math.min(days - 1, to) + 2,
    continuesBefore: from !== null && from < 0,
    continuesAfter: to >= days,
  };
}

export function groupByProject<
  T extends { projectId: number; projectName: string },
>(items: T[]) {
  const projects = new Map<number, { id: number; name: string; items: T[] }>();
  for (const item of items) {
    const project = projects.get(item.projectId) ?? {
      id: item.projectId,
      name: item.projectName,
      items: [],
    };
    project.items.push(item);
    projects.set(item.projectId, project);
  }
  return [...projects.values()];
}
