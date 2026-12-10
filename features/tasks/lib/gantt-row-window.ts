export type GanttPositionedRow<Row> = {
  row: Row;
  index: number;
  top: number;
  height: number;
};

export function positionGanttRows<Row>(
  rows: readonly Row[],
  heightFor: (row: Row) => number,
) {
  let totalHeight = 0;
  const positioned = rows.map((row, index) => {
    const height = heightFor(row);
    const positionedRow = { row, index, top: totalHeight, height };
    totalHeight += height;
    return positionedRow;
  });
  return { positioned, totalHeight };
}

export function windowGanttRows<Row>(
  rows: readonly GanttPositionedRow<Row>[],
  scrollTop: number,
  viewportHeight: number,
  retained: ReadonlySet<number>,
) {
  const overscan = 240;
  const top = Math.max(0, scrollTop - overscan);
  const bottom = scrollTop + viewportHeight + overscan;
  let first = 0;
  let end = rows.length;
  while (first < end) {
    const middle = Math.floor((first + end) / 2);
    const row = rows[middle];
    if (row.top + row.height <= top) first = middle + 1;
    else end = middle;
  }
  const indices = new Set(retained);
  for (
    let index = first;
    index < rows.length && rows[index].top < bottom;
    index++
  )
    indices.add(index);
  return [...indices]
    .sort((first, second) => first - second)
    .flatMap((index) => (rows[index] ? [rows[index]] : []));
}
