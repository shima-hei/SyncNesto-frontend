import { QA_STATUS_LABELS, qaDetailHref } from "@/features/qa/lib/qa";
import {
  correctionStatus,
  requirementWorkflowHref,
} from "@/features/requirements/lib/requirement-workflow-review";
import { specificationHref } from "@/features/specifications/lib/specification";
import { getTaskStatusLabel } from "@/features/tasks/constants/task-options";
import { todoListHref } from "@/features/todos/lib/todo";
import type {
  MyWaitingItem,
  MyWorkItem,
  MyWorkItemType,
  QaItemReadStatus,
} from "@/lib/api/generated/model";

import { WORK_KIND_LABELS, type WorkItem } from "./my-work";

const typeLabels: Record<MyWorkItemType, string> = {
  task: WORK_KIND_LABELS.task,
  todo: WORK_KIND_LABELS.todo,
  qa: WORK_KIND_LABELS.qa,
  requirement_review: "レビュー",
  requirement_formal_approval: "正式承認",
  requirement_correction: "修正依頼",
  design_review: "設計レビュー",
  design_approval: "設計の承認",
};

const isApproval = (type: MyWorkItemType) =>
  type === "requirement_formal_approval" || type === "design_approval";

export function toWorkItem(item: MyWorkItem): WorkItem {
  const base = {
    key: `${item.kind}-${item.id}`,
    kind: item.kind,
    kindLabel: typeLabels[item.type],
    code: item.code,
    title: item.title,
    projectId: item.project_id,
    projectName: item.project_name,
    startDate: item.start_date,
    dueDate: item.due_date,
    isStarted: item.kind === "task" && item.status !== "todo",
    statusLabel: null,
    waitingLabel: null,
    editable: null,
  };
  if (item.kind === "task" || item.kind === "todo") {
    const id = Number(item.id);
    return {
      ...base,
      statusLabel:
        item.kind === "task" ? getTaskStatusLabel(item.status ?? "") : null,
      href:
        item.kind === "task"
          ? `/projects/joined/${item.project_id}/tasks/${id}`
          : todoListHref(item.project_id),
      actionLabel: "開く",
      editable:
        item.can_update && item.version !== null
          ? { type: item.kind, id, version: item.version }
          : null,
    };
  }
  const waiting = (label: string) =>
    item.person_name ? `${item.person_name}さんが${label}` : null;
  if (item.kind === "qa") {
    const answering = item.status === "awaiting_answer";
    return {
      ...base,
      statusLabel: QA_STATUS_LABELS[item.status as QaItemReadStatus],
      waitingLabel: waiting(answering ? "回答待ち" : "確認待ち"),
      href: qaDetailHref(item.project_id, Number(item.id)),
      actionLabel: answering ? "回答する" : "確認する",
    };
  }
  const pending = isApproval(item.type) ? "承認待ち" : "確認待ち";
  if (item.type === "design_review" || item.type === "design_approval")
    return {
      ...base,
      statusLabel: pending,
      waitingLabel: waiting(pending),
      href: specificationHref(item.project_id),
      actionLabel: "確認する",
    };
  const correction = item.type === "requirement_correction";
  return {
    ...base,
    statusLabel:
      correction && item.status !== "pending"
        ? correctionStatus[item.status as keyof typeof correctionStatus]
        : pending,
    href: requirementWorkflowHref(
      item.project_id,
      item.request_id ?? "",
      correction && item.node_id
        ? { nodeId: item.node_id, threadId: item.id }
        : undefined,
    ),
    actionLabel:
      correction && item.status !== "awaiting_confirmation"
        ? "開く"
        : "確認する",
  };
}

export function toWaitingItem(item: MyWaitingItem) {
  const pending =
    item.kind === "qa"
      ? item.status === "awaiting_answer"
        ? "回答待ち"
        : "確認待ち"
      : isApproval(item.type)
        ? "承認待ち"
        : "確認待ち";
  return {
    key: `${item.kind}-${item.id}`,
    kindLabel: typeLabels[item.type],
    code: item.code,
    title: item.title,
    projectName: item.project_name,
    dueDate: item.due_date,
    waitingDays: item.waiting_days,
    waitingLabel:
      item.participant_count > 1
        ? `${item.participant_count}人中${item.pending_count}人が未対応`
        : item.person_name
          ? `${item.person_name}さんの${pending}`
          : item.kind === "qa"
            ? "回答者が未定"
            : pending,
    href:
      item.kind === "qa"
        ? qaDetailHref(item.project_id, Number(item.id))
        : item.type === "design_review" || item.type === "design_approval"
          ? `${specificationHref(item.project_id)}?requests=outgoing`
          : requirementWorkflowHref(item.project_id, item.request_id ?? ""),
  };
}
export type WaitingItem = ReturnType<typeof toWaitingItem>;
