// 列の並びと固定は表示専用。設計書の項目、因子、水準、組み合わせ順は変更しない。
export function frozenColumnCount(
  viewport: number,
  widths: number[],
  requested: number,
  focus?: { index: number; width: number },
  rowHeaderWidth = 48,
) {
  let occupied = rowHeaderWidth;
  let count = 0;
  for (const width of widths.slice(0, requested)) {
    // 指摘先の列が固定領域の後ろに隠れないよう、表示中だけ必要幅を残す。
    const reserve =
      focus && count < focus.index ? Math.max(96, focus.width) : 96;
    if (occupied + width + reserve > viewport) break;
    occupied += width;
    count++;
  }
  return count;
}

export function projectSelection(
  previous: string[],
  next: string[],
  point: { row: number; col: number },
) {
  const col = next.indexOf(previous[point.col]);
  return { row: point.row, col: Math.max(0, col) };
}
