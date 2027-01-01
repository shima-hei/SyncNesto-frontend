import {
  clampGridColumnWidth,
  remainderColumn,
} from "../../../lib/tables/grid-column-width";

export const screenColumns = {
  id: { label: "画面ID", width: 110 },
  title: { label: "画面名", width: 230 },
  implementation_status: { label: "実装状態", width: 104 },
  screen_kind: { label: "画面種別", width: 130 },
  route: { label: "URL・識別子", width: 205 },
  groups: { label: "機能グループ", width: 160 },
  related_apis: { label: "関連API", width: 90 },
  pending_count: { label: "未確定事項", width: 100 },
  assignee: { label: "担当者", width: 140 },
  status: { label: "レビュー・承認状態", width: 150 },
  related_requirements: { label: "関連要件", width: 100 },
  field_count: { label: "項目数", width: 80 },
  updated_at: { label: "更新日時", width: 160 },
} as const;

export type ScreenColumn = keyof typeof screenColumns;
export const screenColumnIds = Object.keys(screenColumns) as ScreenColumn[];
export const defaultScreenColumns = {
  order: screenColumnIds,
  hidden: [
    "related_requirements",
    "field_count",
    "updated_at",
  ] as ScreenColumn[],
  widths: {} as Partial<Record<ScreenColumn, number>>,
  fixed: ["id", "title"] as ScreenColumn[],
};
export const screenColumnWidth = clampGridColumnWidth;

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

export const screenListSelectionWidth = 36;

const compactWidths = {
  id: 96,
  groups: 126,
  related_apis: 76,
  pending_count: 90,
  assignee: 112,
  status: 124,
  implementation_status: 90,
} satisfies Partial<Record<ScreenColumn, number>>;

export function layoutScreenColumns(
  visible: ScreenColumn[],
  overrides: Partial<Record<ScreenColumn, number>>,
  viewportWidth: number,
) {
  const widths = new Map<ScreenColumn, number>(
    visible.map((id) => [id, screenColumns[id].width]),
  );
  const naturalWidth =
    screenListSelectionWidth +
    [...widths.values()].reduce((sum, width) => sum + width, 0);
  // 既定列だけを詰め、画面名と定型的な画面種別の幅を確保する。
  if (viewportWidth > 0 && viewportWidth < naturalWidth) {
    const compact = (
      Object.entries(compactWidths) as [ScreenColumn, number][]
    ).filter(([id]) => widths.has(id));
    let capacity = compact.reduce(
      (sum, [id, min]) => sum + screenColumns[id].width - min,
      0,
    );
    let remaining = Math.min(capacity, naturalWidth - viewportWidth);
    for (const [id, min] of compact) {
      const room = screenColumns[id].width - min;
      const shrink = Math.round((remaining * room) / capacity);
      widths.set(id, screenColumns[id].width - shrink);
      remaining -= shrink;
      capacity -= room;
    }
  }
  // 自動配置を先に決め、指定幅による増減は後続の列だけで調整する。
  // 手前の列が縮むと、ドラッグした右端がポインターに追従できない。
  let remaining = viewportWidth - screenListSelectionWidth;
  for (const width of widths.values()) remaining -= width;
  const title = visible.indexOf("title");
  const route = visible.indexOf("route");
  for (const id of visible) {
    const initial = widths.get(id)!;
    const saved = overrides[id];
    if (saved !== undefined) {
      widths.set(id, saved);
      remaining -= saved - initial;
    } else if (remaining > 0 && (id === "title" || id === "route")) {
      const share =
        id === "title" && route > title
          ? 2 / 3
          : id === "route" && title > route
            ? 1 / 3
            : 1;
      const next = screenColumnWidth(initial + Math.round(remaining * share));
      widths.set(id, next);
      remaining -= next - initial;
    }
  }
  const last = remainderColumn(visible, (id) => overrides[id] !== undefined);
  if (remaining > 0 && last) widths.set(last, widths.get(last)! + remaining);
  return {
    widths,
    width:
      screenListSelectionWidth +
      [...widths.values()].reduce((sum, width) => sum + width, 0),
  };
}
