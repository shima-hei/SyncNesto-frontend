export function clampGridColumnWidth(width: number): number {
  return Math.min(640, Math.max(72, Math.round(width)));
}

// 余白は未指定の列だけに割り振る。保存値とドラッグ中の幅は変更しない。
export function fitGridColumnWidths<Id extends string>(
  widths: Record<Id, number>,
  visible: readonly Id[],
  candidates: readonly Id[],
  available: number,
  specified: (id: Id) => boolean,
  defaultWidth: (id: Id) => number,
) {
  const id = candidates.find((id) => visible.includes(id));
  if (id === undefined || specified(id)) return widths;
  // 右側の列を広げても左側の境界が動かないよう、後続列は既定幅を基準にする。
  const position = visible.indexOf(id);
  const free =
    available -
    visible.reduce(
      (sum, key, index) =>
        sum + (index > position ? defaultWidth(key) : widths[key]),
      0,
    );
  if (free <= 0) return widths;
  return { ...widths, [id]: clampGridColumnWidth(widths[id] + free) };
}
