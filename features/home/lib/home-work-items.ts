import { QA_STATUS_LABELS, qaDetailHref } from "@/features/qa/lib/qa";
import {
  correctionStatus,
  requirementWorkflowHref,
} from "@/features/requirements/lib/requirement-workflow-review";
import { getTaskStatusLabel } from "@/features/tasks/constants/task-options";
import { todoListHref } from "@/features/todos/lib/todo";
import type {
  HomeQaTodoItem,
  HomeRequirementWorkItem,
  HomeTaskRead,
  QaItemReadStatus,
} from "@/lib/api/generated/model";

import { homeTaskHref } from "./home-display";
import type { HomeWorkItem } from "./home-work";

export const taskWorkItem = (task: HomeTaskRead): HomeWorkItem => ({
  key: `task-${task.id}`,
  kind: "task",
  kindLabel: "タスク",
  code: task.task_code,
  title: task.title,
  projectId: task.project_id,
  projectName: task.project_name,
  dueDate: task.due_date,
  statusLabel: getTaskStatusLabel(task.status),
  waitingLabel: null,
  href: homeTaskHref(task),
  actionLabel: "開く",
  completable: null,
});

export function qaTodoWorkItem(item: HomeQaTodoItem): HomeWorkItem {
  const base = {
    key: `${item.kind}-${item.id}`,
    code: item.code,
    title: item.title,
    projectId: item.project_id,
    projectName: item.project_name,
    dueDate: item.due_date,
  };
  if (item.kind === "todo") {
    const completable =
      item.can_update && item.version !== null
        ? { id: item.id, version: item.version }
        : null;
    return {
      ...base,
      kind: "todo",
      kindLabel: "ToDo",
      statusLabel: null,
      waitingLabel: null,
      href: todoListHref(item.project_id),
      actionLabel: completable ? "完了にする" : "開く",
      completable,
    };
  }
  const answering = item.status === "awaiting_answer";
  return {
    ...base,
    kind: "qa",
    kindLabel: "Q&A",
    statusLabel:
      QA_STATUS_LABELS[item.status as QaItemReadStatus] ?? item.status,
    waitingLabel: item.waiting_user_name
      ? `${item.waiting_user_name}さんが${answering ? "回答" : "確認"}待ち`
      : null,
    href: qaDetailHref(item.project_id, item.id),
    actionLabel: answering ? "回答する" : "確認する",
    completable: null,
  };
}

const requirementKindLabels = {
  review: "レビュー",
  formal_approval: "正式承認",
  correction: "修正依頼",
} satisfies Record<HomeRequirementWorkItem["kind"], string>;

export function requirementWorkItem(
  item: HomeRequirementWorkItem,
): HomeWorkItem {
  const correction = item.kind === "correction";
  return {
    key: `review-${item.id}`,
    kind: "review",
    kindLabel: requirementKindLabels[item.kind],
    code: item.version_label,
    title: item.title,
    projectId: item.project_id,
    projectName: item.project_name,
    dueDate: item.due_on,
    statusLabel: !correction
      ? item.kind === "review"
        ? "確認待ち"
        : "承認待ち"
      : item.status === "pending"
        ? "未対応"
        : correctionStatus[item.status],
    waitingLabel: null,
    href: requirementWorkflowHref(
      item.project_id,
      item.request_id,
      correction && item.node_id
        ? { nodeId: item.node_id, threadId: item.id }
        : undefined,
    ),
    actionLabel:
      correction && item.status !== "awaiting_confirmation"
        ? "開く"
        : "確認する",
    completable: null,
  };
}
