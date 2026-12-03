export type GridAddress<Row, Column> = { id: Row; column: Column };

export type GridRange<Row, Column> = {
  anchor: GridAddress<Row, Column>;
  end: GridAddress<Row, Column>;
};

export function getGridRectangle<Row, Column>(
  rows: readonly Row[],
  columns: readonly Column[],
  range: GridRange<Row, Column> | undefined,
) {
  if (!range) return null;
  const firstRow = rows.indexOf(range.anchor.id);
  const lastRow = rows.indexOf(range.end.id);
  const firstColumn = columns.indexOf(range.anchor.column);
  const lastColumn = columns.indexOf(range.end.column);
  if (Math.min(firstRow, lastRow, firstColumn, lastColumn) < 0) return null;
  return {
    top: Math.min(firstRow, lastRow),
    bottom: Math.max(firstRow, lastRow),
    left: Math.min(firstColumn, lastColumn),
    right: Math.max(firstColumn, lastColumn),
  };
}

const arrowOffsets = new Map<string, [number, number]>([
  ["ArrowLeft", [0, -1]],
  ["ArrowRight", [0, 1]],
  ["ArrowUp", [-1, 0]],
  ["ArrowDown", [1, 0]],
]);

export function getAdjacentGridCell<Row, Column>(
  rows: readonly Row[],
  columns: readonly Column[],
  current: GridAddress<Row, Column>,
  key: string,
): GridAddress<Row, Column> | undefined {
  const offset = arrowOffsets.get(key);
  if (!offset) return undefined;
  const row = rows.indexOf(current.id);
  const column = columns.indexOf(current.column);
  if (row < 0 || column < 0) return undefined;
  const id = rows[row + offset[0]];
  const target = columns[column + offset[1]];
  if (id !== undefined && target !== undefined) return { id, column: target };
}
