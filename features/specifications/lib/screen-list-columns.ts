export const screenColumns = {
  id: { label: "画面ID", width: 100 },
  title: { label: "画面名", width: 230 },
  screen_kind: { label: "画面種別", width: 106 },
  groups: { label: "機能グループ", width: 156 },
  related_apis: { label: "関連API", width: 92 },
  pending_count: { label: "未確定事項", width: 100 },
  assignee: { label: "担当者", width: 142 },
  status: { label: "レビュー・承認状態", width: 150 },
  route: { label: "URL・識別子", width: 188 },
  related_requirements: { label: "関連要件", width: 95 },
  field_count: { label: "項目数", width: 80 },
  updated_at: { label: "更新日時", width: 150 },
} as const;

export type ScreenColumn = keyof typeof screenColumns;
export const screenColumnIds = Object.keys(screenColumns) as ScreenColumn[];
export const defaultScreenColumns = {
  order: screenColumnIds,
  hidden: [
    "route",
    "related_requirements",
    "field_count",
    "updated_at",
  ] as ScreenColumn[],
  widths: {} as Partial<Record<ScreenColumn, number>>,
  fixed: ["id", "title"] as ScreenColumn[],
};
export const screenColumnWidth = (value: number) =>
  Math.min(640, Math.max(72, Math.round(value)));

export function readScreenColumnSettings(
  raw: string,
): typeof defaultScreenColumns {
  if (!raw) return defaultScreenColumns;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return defaultScreenColumns;
    const data = value as Partial<
      Record<keyof typeof defaultScreenColumns, unknown>
    >;
    const ids = (field: unknown) =>
      Array.isArray(field)
        ? [
            ...new Set(
              field.filter((id): id is ScreenColumn =>
                screenColumnIds.includes(id),
              ),
            ),
          ]
        : undefined;
    const hidden = ids(data.hidden) ?? defaultScreenColumns.hidden;
    const fixed = (ids(data.fixed) ?? defaultScreenColumns.fixed).filter(
      (id) => id === "id" || id === "title",
    );
    const widths: Partial<Record<ScreenColumn, number>> = {};
    if (data.widths && typeof data.widths === "object") {
      for (const id of screenColumnIds) {
        const width = (data.widths as Record<string, unknown>)[id];
        if (typeof width === "number" && Number.isFinite(width))
          widths[id] = screenColumnWidth(width);
      }
    }
    return {
      order: [...new Set([...(ids(data.order) ?? []), ...screenColumnIds])],
      hidden: hidden.filter((id) => id !== "id" && id !== "title"),
      widths,
      fixed,
    };
  } catch {
    return defaultScreenColumns;
  }
}
