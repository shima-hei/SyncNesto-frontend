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
  "requirement_document.restored": "要件定義書の復元",
  "requirement_section.restored": "要件セクションの復元",
  "requirement.restored": "要件の復元",
  "task.restored": "タスクの復元",
  "specification.restored": "設計書の復元",
  "specification.purged": "設計書の完全削除",
  "qa_item.restored": "Q&Aの復元",
  "qa_item.purged": "Q&Aの完全削除",
  "todo.restored": "ToDoの復元",
  "todo.purged": "ToDoの完全削除",
  "project.goal_source_changed": "案件の目標に使う文書の変更",
  "project.estimate_standard_changed": "見積もり基準の変更",
  "task.gantt_order_updated": "ガントの並び順の変更",
  "task.estimate_revised": "見積もりの更新",
  "task.estimate_baseline_confirmed": "見積もりの基準の確定",
  "task_phase.created": "工程の作成",
  "task_phase.updated": "工程の更新",
  "task_type.saved": "タスク種別の保存",
  "calendar_event.saved": "予定の保存",
  "calendar_event.removed": "予定の削除",
  "schedule_assumption.saved": "日程の前提の保存",
  "schedule_assumption.removed": "日程の前提の削除",
  "todo.promoted_to_task": "ToDoからタスクを作成",
  "qa_item.created": "Q&Aの作成",
  "qa_item.deleted": "Q&Aの削除",
  "qa_item.imported": "Q&Aの取り込み",
  "qa_item.migrated_from_open_issue": "未決事項からQ&Aへの移行",
  "qa_item.visibility_changed": "Q&Aの公開範囲の変更",
  "qa_item.approval_requirement_changed": "Q&Aの承認要否の変更",
  "specification.created": "設計書の作成",
  "specification.updated": "設計書の更新",
  "specification.deleted": "設計書の削除",
  "specification.status_changed": "設計書の状態の変更",
  "specification.implementation_changed": "設計書の実装状態の変更",
  "specification.commented": "設計書へのコメント",
  "specification.comment_resolved": "設計書のコメントの解決",
  "specification.comment_reopened": "設計書のコメントの再開",
  "specification.linked": "設計書の関連付け",
  "specification.unlinked": "設計書の関連付けの解除",
  "specification.memberships_updated": "設計書の分類の変更",
  "specification.openapi_imported": "API定義（OpenAPI）の取り込み",
  "specification.api_merged": "API設計の統合",
  "design_review_request.created": "設計の承認依頼",
  "design_review_request.reviewed": "設計の確認済み",
  "design_review_request.approved": "設計の承認",
  "design_review_request.changes_requested": "設計の修正依頼",
  "design_review_request.cancelled": "設計の承認依頼の取り消し",
  "design_review_request.proxy_approved": "設計の代理承認",
  "design_review_request.target_approved": "設計の個別承認",
  "requirement_workflow.review_requested": "要件のレビュー依頼",
  "requirement_workflow.guest_review_requested": "ゲストへの要件レビュー依頼",
  "requirement_workflow.review_submitted": "要件のレビュー結果の提出",
  "requirement_workflow.guest_decision_cancelled":
    "ゲストへの判断依頼の取り消し",
  "requirement_workflow.formal_approval_requested": "要件の正式承認の依頼",
  "requirement_workflow.formal_approval_approved": "要件の正式承認",
  "requirement_workflow.formal_approval_returned": "要件の正式承認の差し戻し",
  "requirement_verification.created": "要件の確認表の作成",
  "requirement_verification.saved": "要件の確認表の保存",
  "requirement_verdict.requested": "要件の合否判定の依頼",
  "requirement_verdict.decided": "要件の合否判定",
  "requirement_verdict.cancelled": "要件の合否判定の依頼の取り消し",
  "requirement_verdict.withdrawn": "要件の合否判定の撤回",
  "verification_evidence.created": "検証の証跡の作成",
  "verification_evidence.copy_reserved": "証跡のファイルの保全開始",
  "verification_evidence.copy_finished": "証跡のファイルの保全処理の終了",
  "verification_evidence.preserved": "証跡の保全の完了",
  "verification_evidence.cancelled": "証跡の保全の取り消し",
  "verification_evidence.cleanup_checked": "証跡の不要ファイルの確認",
  "verification_evidence.download_issued": "証跡のダウンロード",
  "test_evidence.deleted": "テストの証跡の削除",
  "artifact_release.created": "固定版の作成",
  "artifact_preservation.reserved": "固定版の添付の保全開始",
  "artifact_preservation.completed": "固定版の添付の保全の完了",
  "artifact_preservation.cancelled": "固定版の添付の保全の取り消し",
  "artifact_publication.prepared": "公開内容の準備",
  "artifact_publication.published": "成果物の公開",
  "artifact_publication.grants_added": "成果物の公開先の追加",
  "artifact_publication.grant_revoked": "成果物の公開先の解除",
  "artifact_publication.withdrawn": "成果物の公開の停止",
  "artifact_publication.participation_revoked": "ゲストの参加の解除",
  "shared_attachment.read": "公開した添付の閲覧",
  "shared_attachment.download": "公開した添付のダウンロード",
  "shared_attachment.download_url_issued": "公開した添付のダウンロード準備",
  "fixed_approval.requested": "固定版の承認依頼",
  "fixed_approval.approved": "固定版の承認",
  "fixed_approval.approved_with_exceptions": "固定版の例外つき承認",
  "fixed_approval.rejected": "固定版の差し戻し",
  "fixed_approval.cancelled": "固定版の承認依頼の取り消し",
  "fixed_approval.legacy_archive": "以前の承認記録の保管",
  "fixed_approval.legacy_switch": "以前の承認から固定版の承認への切り替え",
  "guest_invitation.created": "ゲストの招待",
  "guest_invitation.resent": "ゲストの招待の再送",
  "guest_invitation.revoked": "ゲストの招待の取り消し",
  "guest_invitation.expired": "ゲストの招待の期限切れ",
  "guest_invitation.accepted": "ゲストの招待の承諾",
  "guest_invitation.declined": "ゲストの招待の辞退",
  "guest_invitation.delivery_sent": "ゲストの招待メールの送信",
  "guest_invitation.delivery_failed": "ゲストの招待メールの送信失敗",
  "guest_project_profile.updated": "ゲストの案件内の表示情報の更新",
  "tenant.created": "組織の発行",
  "tenant.welcome_email.sent": "組織の案内メールの送信",
  "tenant.welcome_email.failed": "組織の案内メールの送信失敗",
  "mcp.connected": "AIエージェントの接続",
  "mcp.disconnected": "AIエージェントの接続の解除",
  "mcp.operation": "AIエージェントからの操作",
  "auth.login.success": "ログイン",
  "auth.login.failure": "ログインの失敗",
  "auth.logout": "ログアウト",
  "auth.session.revoked": "ログイン状態の無効化",
  "account.initial_password.completed": "初回パスワードの設定",
  "account.password_confirmation.failed": "パスワード確認の失敗",
  "account.password_reset.requested": "パスワード再設定の申請",
  "account.password_reset.completed": "パスワードの再設定",
  "account.password_reset.send_failed": "パスワード再設定メールの送信失敗",
  "account.email_change.requested": "メールアドレス変更の申請",
  "account.email_change.approved": "メールアドレス変更の承認",
  "account.email_change.completed": "メールアドレスの変更",
  "account.mfa.verification_failed": "多要素認証の失敗",
  "account.mfa.code_locked": "認証コードの一時停止",
  "account.mfa.factor_added": "認証方法の追加",
  "account.mfa.factor_removed": "認証方法の削除",
  "account.mfa.factor_renamed": "認証方法の名前の変更",
  "account.mfa.reauthenticated": "本人の再確認",
  "account.mfa.recovery_approved": "多要素認証の復旧の承認",
  "account.mfa.recovery_code_used": "復旧コードの使用",
  "account.mfa.recovery_codes_regenerated": "復旧コードの再発行",
  "account.mfa.notification_failed": "認証の通知メールの送信失敗",
  "review.account_created": "審査用アカウントの作成",
  "review.account_revoked": "審査用アカウントの停止",
};

const RESOURCE_LABELS: Record<string, string> = {
  tenant: "組織",
  user: "ユーザー",
  session: "ログイン",
  project: "案件",
  project_member: "案件メンバー",
  project_task_type: "タスク種別",
  requirement_document: "要件定義書",
  requirement_section: "要件セクション",
  requirement: "要件",
  requirement_workflow: "要件のレビュー・承認",
  requirement_verification: "要件の確認表",
  requirement_verification_request: "要件の合否判定",
  verification_evidence: "検証の証跡",
  specification: "設計書",
  design_review_request: "設計の承認依頼",
  task: "タスク",
  task_phase: "工程",
  calendar_event: "予定",
  schedule_assumption: "日程の前提",
  test_design: "テスト設計書",
  document: "資料",
  document_attachment: "添付ファイル",
  qa_item: "Q&A",
  todo: "ToDo",
  artifact_release: "固定版",
  artifact_preservation: "固定版の添付",
  artifact_publication: "公開した成果物",
  fixed_approval: "固定版の承認",
  guest_invitation: "ゲストの招待",
  guest_project_profile: "ゲストの表示情報",
  mcp_connection: "AIエージェントの接続",
  trash: "ごみ箱",
};

/** 一覧と詳細で、記録の対象を日本語の種類と番号で示す。 */
export const resourceLabel = (
  type: string | null | undefined,
  id?: string | number | null,
) => {
  if (!type) return "対象なし";
  const name = Object.hasOwn(RESOURCE_LABELS, type)
    ? RESOURCE_LABELS[type]
    : type;
  return id === null || id === undefined ? name : `${name} #${id}`;
};

export const eventLabel = (value: string) =>
  Object.hasOwn(EVENT_LABELS, value) ? EVENT_LABELS[value] : value;

const EVENT_CODES = new Map(
  Object.entries(EVENT_LABELS).map(([code, label]) => [label, code]),
);
/** 絞り込み欄には日本語の操作名も、記録されている種別名も入力できる。 */
const eventCode = (value: string) => EVENT_CODES.get(value) ?? value;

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
    event_type: eventCode(filters.event.trim()) || undefined,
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
