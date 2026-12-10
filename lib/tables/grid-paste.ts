import {
  getGridRectangle,
  type GridAddress,
  type GridRange,
} from "./grid-geometry";
import { parseDelimitedText } from "./tabular-text";

export function planGridPaste<Row, Column>(
  text: string,
  rows: readonly Row[],
  columns: readonly Column[],
  current: GridAddress<Row, Column>,
  range?: GridRange<Row, Column>,
  preserveBlankRows = false,
) {
  const selected = getGridRectangle(rows, columns, range);
  const row = rows.indexOf(current.id);
  const column = columns.indexOf(current.column);
  if (row < 0 || column < 0)
    throw new Error("表示中のセルを選択してください。");
  const matrix = parseDelimitedText(
    text,
    "\t",
    {
      rows: 100,
      bytes: 1024 * 1024,
    },
    !preserveBlankRows,
  ).map((row) => row.values);
  if (!matrix.length) throw new Error("貼り付ける表が空です。");
  if (matrix.some((entry) => entry.length !== matrix[0].length))
    throw new Error("列数が揃った範囲を貼り付けてください。");
  const within =
    selected &&
    row >= selected.top &&
    row <= selected.bottom &&
    column >= selected.left &&
    column <= selected.right;
  const top = within ? selected.top : row;
  const left = within ? selected.left : column;
  const repeated = within && matrix.length === 1 && matrix[0].length === 1;
  const height = repeated ? selected.bottom - selected.top + 1 : matrix.length;
  const width = repeated
    ? selected.right - selected.left + 1
    : matrix[0].length;
  if (
    top + height > rows.length ||
    left + width > columns.length ||
    height > 100
  )
    throw new Error("貼り付け範囲がこのページを超えています。");
  if (
    within &&
    !repeated &&
    (height !== selected.bottom - selected.top + 1 ||
      width !== selected.right - selected.left + 1)
  )
    throw new Error("コピー元と選択範囲の行数・列数を合わせてください。");
  return Array.from({ length: height }, (_, r) =>
    Array.from({ length: width }, (_, c) => ({
      address: { id: rows[top + r], column: columns[left + c] },
      value: repeated ? matrix[0][0] : matrix[r][c],
    })),
  ).flat();
}
