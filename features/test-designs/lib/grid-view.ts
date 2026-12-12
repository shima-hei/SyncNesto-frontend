// 列の並びと固定は表示専用。設計書の項目、因子、水準、組み合わせ順は変更しない。
export function frozenColumnCount(
  viewport: number,
  widths: number[],
  requested: number,
) {
  let occupied = 48;
  let count = 0;
  for (const width of widths.slice(0, requested)) {
    if (occupied + width + 96 > viewport) break;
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
