export const implementationLabels = {
  not_implemented: "未実装",
  implemented: "実装済み",
  deprecated: "廃止",
} as const;

export type ImplementationStatus = keyof typeof implementationLabels;

/** 一覧の絞り込み。「廃止を除く」には未設定の設計も含む。 */
export const implementationFilterLabels = {
  active: "廃止を除く",
  ...implementationLabels,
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

/** URLや保存済みの設定にある未知の値は、絞り込みなしとして扱う。 */
export const implementationFilter = (
  value: string | null | undefined,
): ImplementationFilter | undefined =>
  value && Object.hasOwn(implementationFilterLabels, value)
    ? (value as ImplementationFilter)
    : undefined;
