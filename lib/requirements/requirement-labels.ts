export const REQUIREMENT_DOCUMENT_STATUS_OPTIONS = [
  { value: "draft", label: "下書き" },
  { value: "reviewing", label: "レビュー中" },
  { value: "approved", label: "承認済み" },
  { value: "rejected", label: "差し戻し" },
] as const;

export const REQUIREMENT_STATUS_OPTIONS = [
  { value: "draft", label: "下書き" },
  { value: "reviewing", label: "レビュー中" },
  { value: "approved", label: "承認済み" },
  { value: "rejected", label: "差し戻し" },
  { value: "implementing", label: "実装中" },
  { value: "implemented", label: "実装済み" },
  { value: "tested", label: "テスト済み" },
  { value: "on_hold", label: "保留" },
  { value: "deprecated", label: "廃止" },
] as const;

/** 承認権限がない人には「承認済み」を出さない。承認済みの要件では現在値として残す。 */
export const getSelectableRequirementStatusOptions = (
  canApprove: boolean,
  savedStatus: string,
) =>
  REQUIREMENT_STATUS_OPTIONS.filter(
    ({ value }) =>
      value !== "approved" || canApprove || savedStatus === "approved",
  );

export const REQUIREMENT_PRIORITY_OPTIONS = [
  { value: "must", label: "必須" },
  { value: "should", label: "推奨" },
  { value: "could", label: "任意" },
  { value: "won't", label: "対象外" },
] as const;

/** 入力の選択肢にはないが、APIやMCPから保存されうる優先度。表示だけに使う。 */
const LEGACY_PRIORITY_LABELS = new Map([
  ["high", "高"],
  ["medium", "中"],
  ["low", "低"],
]);

export const REQUIREMENT_TYPE_OPTIONS = [
  { value: "business", label: "業務要件" },
  { value: "functional", label: "機能要件" },
  { value: "non_functional", label: "非機能要件" },
  { value: "screen", label: "画面要件" },
  { value: "data", label: "データ要件" },
  { value: "role", label: "権限要件" },
  { value: "operation", label: "運用要件" },
  { value: "migration", label: "移行要件" },
  { value: "constraint", label: "制約" },
  { value: "assumption", label: "前提条件" },
  { value: "integration", label: "外部連携" },
  { value: "report", label: "帳票要件" },
] as const;

export const getRequirementDocumentStatusLabel = (status?: string | null) => {
  return (
    REQUIREMENT_DOCUMENT_STATUS_OPTIONS.find(
      (option) => option.value === status,
    )?.label ??
    status ??
    "-"
  );
};

export const getRequirementStatusLabel = (status?: string | null) => {
  return (
    REQUIREMENT_STATUS_OPTIONS.find((option) => option.value === status)
      ?.label ??
    status ??
    "-"
  );
};

export const getRequirementPriorityLabel = (priority?: string | null) => {
  return (
    REQUIREMENT_PRIORITY_OPTIONS.find((option) => option.value === priority)
      ?.label ??
    LEGACY_PRIORITY_LABELS.get(priority ?? "") ??
    priority ??
    "-"
  );
};

export const getRequirementTypeLabel = (type?: string | null) => {
  return (
    REQUIREMENT_TYPE_OPTIONS.find((option) => option.value === type)?.label ??
    type ??
    "-"
  );
};
