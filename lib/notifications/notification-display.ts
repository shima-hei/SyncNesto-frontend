import type { NotificationRead } from "@/lib/api/generated/model";

export function notificationMessage(notification: NotificationRead) {
  const { actor_name, target_title } = notification.snapshot;
  switch (notification.type) {
    case "assigned":
      return `${actor_name}さんがあなたを「${target_title}」の${notification.target_type === "requirement" ? "オーナー" : notification.target_type === "qa_item" ? "回答者" : "担当者"}に設定しました`;
    case "mentioned":
      return `${actor_name}さんが「${target_title}」のコメントであなたをメンションしました`;
    case "shared_comment_replied":
      return `${actor_name}さんが「${target_title}」の共有コメントに返信しました`;
    case "task_returned":
      return `${actor_name}さんが「${target_title}」を差し戻しました`;
    case "fixed_approval_requested": {
      const kind =
        notification.context.target_kind === "requirement"
          ? "合意"
          : notification.context.target_kind === "requirement_document"
            ? "正式承認"
            : "承認";
      return `${actor_name}から「${target_title}」の${kind}依頼が届きました`;
    }
    case "fixed_approval_decided": {
      const label =
        notification.context.action === "rejected"
          ? "差し戻し"
          : notification.context.action === "approved_with_exceptions"
            ? "例外あり正式承認"
            : notification.context.target_kind === "requirement"
              ? "合意"
              : notification.context.target_kind === "requirement_document"
                ? "正式承認"
                : "承認";
      return `${actor_name}が「${target_title}」を${label}しました`;
    }
    case "fixed_approval_cancelled":
      return `${actor_name}が「${target_title}」への依頼を取り消しました`;
    case "qa_answered":
      return `${actor_name}さんが「${target_title}」に回答しました`;
    case "qa_returned":
      return `${actor_name}さんが「${target_title}」の回答を差し戻しました`;
    case "qa_resolved":
      return `${actor_name}さんが「${target_title}」を解決済みにしました`;
    case "qa_due":
      return `「${target_title}」の回答希望日が近づいています`;
    case "todo_due":
      return `ToDo「${target_title}」の期限が近づいています`;
    case "design_proxy_approved":
      return `${actor_name}さんが「${target_title}」の承認をあなたの代理で記録しました`;
  }
}

export function notificationHref(
  notification: NotificationRead,
): string | null {
  if (notification.target_status !== "available" || !notification.project_id) {
    return null;
  }
  const base = `/projects/joined/${notification.project_id}`;
  const {
    document_id,
    requirement_id,
    task_id,
    design_id,
    subject_type,
    subject_id,
  } = notification.context;
  const targetId = encodeURIComponent(notification.target_id);
  switch (notification.target_type) {
    case "shared_publication_comment": {
      const { publication_id, thread_id } = notification.context;
      if (!publication_id || !thread_id) return null;
      const params = new URLSearchParams({
        publication: publication_id,
        view: "discussion",
        thread: thread_id,
      });
      return `${base}/artifact-publications?${params}#shared-comments`;
    }
    case "fixed_approval":
      return notification.context.approval_id
        ? `${base}/fixed-approvals/${encodeURIComponent(notification.context.approval_id)}`
        : null;
    case "task":
      return `${base}/tasks/${targetId}`;
    case "requirement":
      return document_id
        ? `${base}/requirements/${document_id}/items/${targetId}`
        : null;
    case "open_issue":
      return document_id
        ? `${base}/requirements/${document_id}?tab=issues`
        : null;
    case "task_comment":
      return task_id ? `${base}/tasks/${task_id}` : null;
    case "qa_item":
      return `${base}/qa/${targetId}`;
    case "todo":
      return `${base}/todos?todo=${targetId}`;
    case "specification": {
      const path = `${base}/specifications/${targetId}`;
      return subject_type === "revision" && subject_id
        ? `${path}?tab=history&version=${encodeURIComponent(subject_id)}`
        : path;
    }
    case "qa_comment":
      return notification.context.qa_item_id
        ? `${base}/qa/${notification.context.qa_item_id}`
        : null;
    case "requirement_comment":
      return document_id && requirement_id
        ? `${base}/requirements/${document_id}/items/${requirement_id}`
        : null;
    case "requirement_target_comment":
      if (!document_id) return null;
      if (requirement_id)
        return `${base}/requirements/${document_id}/items/${requirement_id}`;
      return `${base}/requirements/${document_id}?tab=${subject_type === "open_issue" ? "issues" : "overview"}`;
    case "test_design_comment": {
      if (!design_id) return null;
      const params = new URLSearchParams();
      if (subject_type === "test_item" && subject_id)
        params.set("item", subject_id);
      if (subject_type === "pattern_table" && subject_id) {
        params.set("tab", "patterns");
        params.set("table", subject_id);
      }
      if (
        subject_type &&
        ["factor", "factor_level", "combination", "expected_value"].includes(
          subject_type,
        ) &&
        /^[1-9]\d*$/.test(notification.target_id)
      ) {
        params.set("patternComment", notification.target_id);
      }
      return `${base}/test-designs/${design_id}${params.size ? `?${params}` : ""}`;
    }
  }
}

export function notificationDateGroup(createdAt: string, now = new Date()) {
  const date = new Date(createdAt);
  const dateKey = (value: Date) =>
    `${value.getFullYear()}-${value.getMonth()}-${value.getDate()}`;
  if (dateKey(date) === dateKey(now)) return "今日";
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (dateKey(date) === dateKey(yesterday)) return "昨日";
  return new Intl.DateTimeFormat("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}
