import {
  gridMenuTarget,
  type getGridRectangle,
} from "@/lib/tables/grid-geometry";
import type { GridRow, GridColumn } from "../components/tables/design-grid";

export type DesignRect = NonNullable<ReturnType<typeof getGridRectangle>>;

export function designMenuTarget(
  rows: GridRow[],
  columns: GridColumn[],
  selection: DesignRect,
  row: number,
  col: number | "row",
) {
  const item = rows[row];
  if (!item || !columns.length) return;
  if (col === "row")
    return {
      kind: "row" as const,
      label: `${row + 1}行目`,
      rect: { top: row, bottom: row, left: 0, right: columns.length - 1 },
      row,
      col,
      rows,
      columns,
    };
  if (!columns[col]) return;
  const target = gridMenuTarget(
    rows.map((r) => r.id),
    columns.map((c) => c.key),
    selection,
    { id: item.id, column: columns[col].key },
    (_, index) => columns[index].label,
  );
  if (!target) return;
  const rect = target.selected
    ? selection
    : { top: row, bottom: row, left: col, right: col };
  return {
    kind:
      rect.top !== rect.bottom || rect.left !== rect.right
        ? ("range" as const)
        : ("cell" as const),
    label: target.label,
    rect,
    row,
    col,
    rows,
    columns,
  };
}

export function designMenuAction(
  sheet: string,
  row: GridRow,
  column: GridColumn,
  readOnly: boolean,
) {
  if (readOnly || column.readOnly) return;
  if (sheet === "matrix") {
    if (column.key === "factor" && row.id.startsWith("expected:")) return;
    if (column.key !== "level" && column.key !== "factor")
      return row.id.startsWith("factor:") ? undefined : "toggle";
  }
  return "edit";
}
