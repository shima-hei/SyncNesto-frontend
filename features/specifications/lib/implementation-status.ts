export const implementationLabels = {
  not_implemented: "未実装",
  implemented: "実装済み",
  deprecated: "廃止",
} as const;

export type ImplementationStatus = keyof typeof implementationLabels;

export const plannedLabel = "改修予定";

export type ImplementationState = {
  implementation_status?: ImplementationStatus | null;
  change_count?: number;
};

/** 実装状態を変えるときに確かめる内容。 */
export type ImplementationRow = ImplementationState & {
  id: number;
  title: string;
  version: number;
  implemented_version?: number | null;
};

/** 改修予定は人が選ぶ状態ではなく、実装済みの版から内容が変わっていることを示す。 */
export const isPlanned = (row: ImplementationState) =>
  row.implementation_status === "implemented" && Boolean(row.change_count);

/** 一覧の絞り込み。「廃止を除く」には未設定の設計も含む。 */
export const implementationFilterLabels = {
  needed: "実装が必要（未実装・改修予定）",
  active: "廃止を除く",
  not_implemented: implementationLabels.not_implemented,
  planned: plannedLabel,
  implemented: implementationLabels.implemented,
  deprecated: implementationLabels.deprecated,
  unset: "実装状態：未設定",
} as const;

export type ImplementationFilter = keyof typeof implementationFilterLabels;

export const implementationLabel = (
  status: ImplementationStatus | null | undefined,
) => (status ? implementationLabels[status] : "未設定");

export const implementationValue = (
  value: string,
): ImplementationStatus | null =>
  Object.hasOwn(implementationLabels, value)
    ? (value as ImplementationStatus)
    : null;

/** 2つのバッジと同じ内容を、表のコピーなどで文字にする。 */
export const implementationText = (row: ImplementationState) =>
  implementationLabel(row.implementation_status) +
  (isPlanned(row) ? `・${plannedLabel}` : "");

/** まとめて実装済みにしたとき、1件ごとに何が変わるか。 */
export const implementedResult = (row: ImplementationRow) => {
  const result = `実装済み（版${row.version}）`;
  if (isPlanned(row)) return `変更点 ${row.change_count}件 → ${result}`;
  return row.implementation_status === "implemented"
    ? `${result}のまま`
    : `${implementationLabel(row.implementation_status)} → ${result}`;
};

/** URLや保存済みの設定にある未知の値は、絞り込みなしとして扱う。 */
export const implementationFilter = (
  value: string | null | undefined,
): ImplementationFilter | undefined =>
  value && Object.hasOwn(implementationFilterLabels, value)
    ? (value as ImplementationFilter)
    : undefined;
