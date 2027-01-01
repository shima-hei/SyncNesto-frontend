import type { StatusTone } from "@/components/shared/display/status-badge";
import type {
  QaItemRead,
  QaItemReadStatus,
  QaItemReadVisibility,
} from "@/lib/api/generated/model";

export const QA_STATUS_LABELS: Record<QaItemReadStatus, string> = {
  awaiting_answer: "回答待ち",
  awaiting_confirmation: "確認待ち",
  resolved: "解決済み",
  withdrawn: "取り下げ",
};

export const QA_STATUS_TONES: Record<QaItemReadStatus, StatusTone> = {
  awaiting_answer: "info",
  awaiting_confirmation: "progress",
  resolved: "success",
  withdrawn: "neutral",
};

export const QA_STATUSES = Object.keys(QA_STATUS_LABELS) as QaItemReadStatus[];
export const QA_OPEN_STATUSES: QaItemReadStatus[] = [
  "awaiting_answer",
  "awaiting_confirmation",
];

export const QA_VISIBILITY_LABELS: Record<QaItemReadVisibility, string> = {
  internal: "社内限定",
  customer: "顧客公開",
};

export const QA_SCOPES = [
  { value: "all", label: "すべて" },
  { value: "assigned_to_me", label: "自分への質問" },
  { value: "asked_by_me", label: "自分の質問" },
] as const;
export type QaScope = (typeof QA_SCOPES)[number]["value"];

export const QA_PAGE_SIZE = 50;

export const qaListHref = (projectId: number) =>
  `/projects/joined/${projectId}/qa`;
export const qaDetailHref = (projectId: number, qaId: number) =>
  `${qaListHref(projectId)}/${qaId}`;

// URLの状態条件。"open" は回答待ちと確認待ちをまとめる。
export function parseQaStatuses(value: string): QaItemReadStatus[] {
  if (value === "open") return QA_OPEN_STATUSES;
  return value
    .split(",")
    .filter((item): item is QaItemReadStatus =>
      Object.hasOwn(QA_STATUS_LABELS, item),
    );
}

export function qaStatusFilterLabel(value: string) {
  if (value === "open") return "未解決";
  return parseQaStatuses(value)
    .map((status) => QA_STATUS_LABELS[status])
    .join("・");
}

// 期限超過はAPIの判定（未解決かつ回答希望日が過去）をそのまま使う。
export const isQaOverdue = (item: Pick<QaItemRead, "is_overdue">) =>
  item.is_overdue;

export const QA_CHANGE_FIELD_LABELS: Record<string, string> = {
  title: "件名",
  question: "質問内容",
  answer: "回答",
  answerer_id: "回答者",
  due_date: "回答希望日",
  category_id: "分類",
  visibility: "公開範囲",
  requirement_document_id: "要件定義書",
  blocks_approval: "承認前に解決が必要",
  impact_scope: "影響範囲",
  status: "状態",
};

export const QA_ACTION_LABELS: Record<string, string> = {
  created: "登録",
  updated: "変更",
  status_changed: "状態を変更",
  answered: "回答",
  accepted: "了承",
  returned: "差し戻し",
  withdrawn: "取り下げ",
  reopened: "再開",
  link_added: "関連付け",
  link_removed: "関連を解除",
  deleted: "削除",
  task_created: "タスク化",
  todo_created: "ToDo化",
  requirement_created: "要件へ反映",
  comment_added: "コメント",
  comment_deleted: "コメントを削除",
};

// 招待ゲストの共有ワークスペース側の入口（QA-007）。
export const guestQaListHref = (participationId: string) =>
  `/shared/projects/${encodeURIComponent(participationId)}/qa`;
export const guestQaDetailHref = (participationId: string, qaId: number) =>
  `${guestQaListHref(participationId)}/${qaId}`;

export const PENDING_IMAGE_MESSAGE =
  "画像のアップロードを完了するか、取り消してから保存してください";
