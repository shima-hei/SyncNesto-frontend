import type {
  ListTodosProjectsProjectIdTodosGetParams,
  SmartLinkReference,
  TodoLinkRead,
  TodoRead,
} from "@/lib/api/generated/model";
import { smartLinkPath } from "@/lib/smart-links/reference";

export const todoKeys = {
  all: (projectId: number) => ["todos", projectId] as const,
  list: (projectId: number, params: ListTodosProjectsProjectIdTodosGetParams) =>
    [...todoKeys.all(projectId), "list", params] as const,
};

export const todoListHref = (projectId: number) =>
  `/projects/joined/${projectId}/todos`;

// 一覧を開き、そのToDoの位置へ移動する。
export const todoHref = (projectId: number, todoId: number) =>
  `${todoListHref(projectId)}?todo=${todoId}`;

export const TODO_STATES = [
  { value: "all", label: "すべて" },
  { value: "open", label: "未完了" },
  { value: "done", label: "完了済み" },
] as const;
export type TodoStateFilter = (typeof TODO_STATES)[number]["value"];

export const TODO_ASSIGNEES = [
  { value: "me", label: "自分" },
  { value: "all", label: "全員" },
] as const;
export type TodoAssigneeFilter = (typeof TODO_ASSIGNEES)[number]["value"];

export const parseTodoState = (value: string): TodoStateFilter =>
  TODO_STATES.some((state) => state.value === value)
    ? (value as TodoStateFilter)
    : "all";

export const parseTodoAssignee = (value: string): TodoAssigneeFilter =>
  value === "all" ? "all" : "me";

// 完了の割合（0〜100の整数）。件数がなければ0。
export function todoProgress(openCount: number, doneCount: number) {
  const total = openCount + doneCount;
  return total === 0 ? 0 : Math.round((doneCount / total) * 100);
}

// IMEの変換確定のEnterでは登録しない。
export function isSubmitEnter(event: {
  key: string;
  shiftKey?: boolean;
  nativeEvent: { isComposing?: boolean; keyCode?: number };
}) {
  return (
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.nativeEvent.isComposing &&
    event.nativeEvent.keyCode !== 229
  );
}

const RELATION_LABELS: Partial<Record<TodoLinkRead["relation_type"], string>> =
  { promoted_task: "タスク化", from_qa: "Q&Aから" };

// 親の成果物がないと開けない種別。
const CONTAINED_KINDS = ["requirement", "test_item", "test_case"];

// 関連先へのリンク。名前は画面で閲覧権限を確かめて取得する。
export function todoLinkTarget(projectId: number, link: TodoLinkRead) {
  const relation = RELATION_LABELS[link.relation_type] ?? null;
  if (link.kind === "qa_item")
    return {
      kind: "qa_item" as const,
      id: link.id,
      relation,
      href: `/projects/joined/${projectId}/qa/${link.id}`,
    };
  if (CONTAINED_KINDS.includes(link.kind) && link.container_id === null)
    return null;
  const kind = link.kind as SmartLinkReference["kind"];
  const href: string | undefined = smartLinkPath({
    kind,
    id: link.id,
    project_id: projectId,
    container_id: link.container_id,
  });
  return href ? { kind, id: link.id, relation, href } : null;
}

// 行の編集から送る差分。変更した項目だけを送る。
export function todoUpdatePayload(
  todo: Pick<TodoRead, "title" | "due_date" | "note" | "assignee">,
  draft: {
    title: string;
    dueDate: string;
    note: string;
    assigneeId: number | null;
  },
) {
  const payload: {
    title?: string;
    due_date?: string | null;
    note?: string | null;
    assignee_id?: number | null;
  } = {};
  const title = draft.title.trim();
  if (title !== todo.title) payload.title = title;
  const due = draft.dueDate || null;
  if (due !== (todo.due_date ?? null)) payload.due_date = due;
  const note = draft.note.trim() || null;
  if (note !== (todo.note ?? null)) payload.note = note;
  if (draft.assigneeId !== (todo.assignee?.id ?? null))
    payload.assignee_id = draft.assigneeId;
  return payload;
}
