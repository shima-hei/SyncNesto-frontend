export function clampGridColumnWidth(width: number): number {
  return Math.min(640, Math.max(72, Math.round(width)));
}

// 余りを受け持つ列。手で決めた幅は最後まで使わず、先頭の識別子の列も避ける。
export function remainderColumn<Id extends string>(
  visible: readonly Id[],
  specified: (id: Id) => boolean,
): Id | undefined {
  return (
    visible.findLast((id, index) => index > 0 && !specified(id)) ??
    visible.at(-1)
  );
}

// 表の右端に隙間を残さない。保存値とドラッグ中の幅は縮めず、
// 余りは候補の列、残りがあれば後方の列の順に割り振る。
export function fitGridColumnWidths<Id extends string>(
  widths: Record<Id, number>,
  visible: readonly Id[],
  candidates: readonly Id[],
  available: number,
  specified: (id: Id) => boolean,
  defaultWidth: (id: Id) => number,
) {
  const fitted = { ...widths };
  const id = candidates.find((id) => visible.includes(id));
  if (id !== undefined && !specified(id)) {
    // 右側の列を広げても左側の境界が動かないよう、後続列は既定幅を基準にする。
    const position = visible.indexOf(id);
    const free =
      available -
      visible.reduce(
        (sum, key, index) =>
          sum + (index > position ? defaultWidth(key) : widths[key]),
        0,
      );
    if (free > 0) fitted[id] = clampGridColumnWidth(widths[id] + free);
  }
  const rest = available - visible.reduce((sum, key) => sum + fitted[key], 0);
  const last = remainderColumn(visible, specified);
  if (rest > 0 && last !== undefined) fitted[last] += rest;
  return fitted;
}
