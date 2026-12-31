import type { ListAuditLogsTenantsCurrentAuditLogsGetParams } from "@/lib/api/generated/model";

export type AuditFilters = {
  from: string;
  to: string;
  actor: string;
  project: string;
  event: string;
};
export const EMPTY_FILTERS: AuditFilters = {
  from: "",
  to: "",
  actor: "",
  project: "",
  event: "",
};

export const EVENT_LABELS: Record<string, string> = {
  "project.created": "案件作成",
  "project.updated": "案件更新",
  "project.deleted": "案件削除",
  "project_member.added": "案件メンバー追加",
  "project_member.role_changed": "案件権限変更",
  "project_member.removed": "案件メンバー削除",
  "task.created": "タスク作成",
  "task.updated": "タスク更新",
  "task.deleted": "タスク削除",
  "document.created": "資料作成",
  "document.updated": "資料更新",
  "document.deleted": "資料削除",
  "document.restored": "資料復元",
  "document_attachment.restored": "添付ファイル復元",
  "test_design.created": "テスト設計書作成",
  "test_design.updated": "テスト設計書更新",
  "test_design.cases_generated": "テストケース生成",
  "test_design.case_updated": "テスト実行結果の保存",
  "test_design.case_refreshed": "テストケースの設計内容更新",
  "test_design.deleted": "テスト設計書削除",
  "test_design.restored": "テスト設計書復元",
  "requirement.created": "要件作成",
  "requirement.updated": "要件更新",
  "requirement.deleted": "要件削除",
  "tenant.member_added": "組織メンバー追加",
  "tenant.member_updated": "組織メンバー更新",
  "tenant.member_removed": "組織メンバー削除",
  "tenant.user_created": "組織ユーザー作成",
  "tenant.invitation_created": "組織への招待",
  "tenant.invitation_resent": "組織への招待の再送",
  "tenant.invitation_canceled": "組織への招待の取り消し",
  "tenant.invitation_accepted": "組織への招待の承諾",
  "tenant.invitation_declined": "組織への招待の辞退",
  "tenant.updated": "組織設定更新",
  "trash.purged": "保持期限後の完全削除",
  "trash.cleanup": "保持期限後の回収ジョブ",
  "requirement_document.purged": "要件定義書の完全削除",
  "requirement_section.purged": "要件セクションの完全削除",
  "requirement.purged": "要件の完全削除",
  "task.purged": "タスクの完全削除",
  "test_design.purged": "テスト設計書の完全削除",
  "document.purged": "資料の完全削除",
  "document_attachment.purged": "添付ファイルの完全削除",
};

export const eventLabel = (value: string) =>
  Object.hasOwn(EVENT_LABELS, value) ? EVENT_LABELS[value] : value;

const DETAIL_LABELS: Record<string, string> = {
  id: "対象ID",
  updated_fields: "更新項目",
  role_key: "権限",
  before_role_key: "変更前の権限",
  after_role_key: "変更後の権限",
  version: "版番号",
  restored_version: "復元後の版番号",
  retention_days: "保持日数",
  count: "件数",
  purged_count: "完全削除件数",
  failed_count: "失敗件数",
  mode: "実行方式",
};
const VALUE_LABELS: Record<string, string> = {
  title: "タイトル",
  body: "本文",
  description: "説明",
  status: "状態",
  priority: "優先度",
  assignee_id: "担当者",
  start_date: "開始日",
  due_date: "期限",
  progress: "進捗",
  name: "名前",
  display_name: "表示名",
  department: "部署",
  position: "役職",
  role_key: "権限",
  requirement_type: "要件種別",
  parent_task_id: "親タスク",
  section_id: "セクション",
  sort_order: "表示順",
  tag: "タグ",
  tags: "タグ",
  version: "版番号",
  deleted_at: "削除日時",
  tenant_owner: "組織所有者",
  tenant_admin: "組織管理者",
  tenant_member: "組織メンバー",
  system_admin: "運営管理者",
  project_admin: "案件管理者",
  manager: "マネージャー",
  member: "メンバー",
  viewer: "閲覧者",
  dry_run: "対象確認",
  execute: "完全削除",
};
export const detailLabel = (key: string) =>
  Object.hasOwn(DETAIL_LABELS, key) ? DETAIL_LABELS[key] : key;
export const detailValue = (value: unknown): string => {
  if (Array.isArray(value)) return value.map(detailValue).join("、") || "なし";
  const text = String(value);
  return Object.hasOwn(VALUE_LABELS, text) ? VALUE_LABELS[text] : text;
};

function positiveId(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!/^[1-9]\d*$/.test(trimmed) || Number(trimmed) > 2147483647)
    throw new Error("IDは1〜2147483647の整数で入力してください。");
  return Number(trimmed);
}

function localDate(value: string): Date | undefined {
  if (!value) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw new Error("日付を確認してください。");
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  )
    throw new Error("日付を確認してください。");
  return date;
}

export const AUDIT_MAX_PAGE = 500;

export function auditParams(
  filters: AuditFilters,
  page = 1,
): ListAuditLogsTenantsCurrentAuditLogsGetParams {
  if (!Number.isInteger(page) || page < 1 || page > AUDIT_MAX_PAGE)
    throw new Error("ページは1〜500で指定してください。");
  if (filters.event.length > 100)
    throw new Error("操作種別は100文字以内で入力してください。");
  const from = localDate(filters.from);
  const before = localDate(filters.to);
  if (before) before.setDate(before.getDate() + 1);
  if (from && before && from >= before)
    throw new Error("開始日は終了日以前にしてください。");
  return {
    event_type: filters.event.trim() || undefined,
    actor_user_id: positiveId(filters.actor),
    project_id: positiveId(filters.project),
    created_from: from?.toISOString(),
    created_before: before?.toISOString(),
    page,
    page_size: 25,
  };
}

export function readAuditSearch(key: string) {
  if (key) {
    try {
      const value = sessionStorage.getItem(key);
      if (value) {
        const { from, to, actor, project, event, page } = JSON.parse(value);
        if (
          [from, to, actor, project, event].every(
            (v) => typeof v === "string",
          ) &&
          typeof page === "number"
        ) {
          const applied: AuditFilters = { from, to, actor, project, event };
          return { applied, params: auditParams(applied, page) };
        }
      }
    } catch {
      // Invalid or inaccessible storage must not prevent a fresh query.
    }
  }
  return { applied: EMPTY_FILTERS, params: auditParams(EMPTY_FILTERS) };
}

export function applyAuditSearch(key: string, applied: AuditFilters, page = 1) {
  const params = auditParams(applied, page);
  if (key) {
    try {
      if (page === 1 && Object.values(applied).every((value) => !value.trim()))
        sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify({ ...applied, page }));
    } catch {
      // Keep the applied query in memory when storage is unavailable.
    }
  }
  return { applied, params };
}
