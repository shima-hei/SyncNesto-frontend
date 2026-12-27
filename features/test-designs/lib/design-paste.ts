import type { CellStyle, DesignLayout } from "@/lib/api/generated/model";
import type {
  CellEdit,
  GridColumn,
  GridRow,
} from "../components/tables/design-grid";
import { matrixSelection } from "./matrix";

export type DraftPasteCell = {
  edit: CellEdit;
  rowId: string | undefined;
  before: string;
  beforeStyle: CellStyle | undefined;
  label: string;
  error?: string;
};

export type PasteGrid = {
  cells: DraftPasteCell[];
  sheet: string;
  rows: GridRow[];
  columns: GridColumn[];
  layout: DesignLayout;
  appendRow: boolean;
};

export function matrixPasteError(row: GridRow, key: string, value: string) {
  if (key === "factor") {
    if (row.id.startsWith("expected:") && value.trim())
      return "期待値の行では因子名を変更できません";
    if (row.values.factor && !row.id.startsWith("expected:") && !value.trim())
      return "因子名は空欄にできません";
  } else if (key === "level") {
    if (!value.trim()) return "水準・期待値の名称は空欄にできません";
  } else if (matrixSelection(value) === undefined) {
    return "選択は○または●、解除は空欄を入力してください";
  } else if (row.id.startsWith("factor:") && matrixSelection(value)) {
    return "先に水準を追加してください";
  }
}

export function reviewDesignPaste(
  { cells, sheet, rows, columns, layout, appendRow }: PasteGrid,
  clearBlanks: boolean,
) {
  const targets = clearBlanks
    ? cells
    : cells.filter(({ edit }) => edit.value !== "");
  const errors = targets.filter(({ error }) => error);
  const byKey = new Map(columns.map((column) => [column.key, column]));
  const stale = targets.some(({ edit, rowId, before, beforeStyle, error }) => {
    const row = rows[edit.row];
    const column = byKey.get(edit.key);
    return (
      row?.id !== rowId ||
      (row?.values[edit.key] ?? "") !== before ||
      (row &&
        layout.cells?.[`${sheet}:${row.id}:${edit.key}`] !== beforeStyle) ||
      !column ||
      (!error &&
        ((!row && !appendRow) ||
          column.readOnly ||
          (edit.value &&
            column.options &&
            !column.options.includes(edit.value))))
    );
  });
  return { targets, errors, stale };
}

export const pastePageSize = 100;

export function pastePage(
  cells: DraftPasteCell[],
  page: number,
  clearBlanks: boolean,
) {
  const start = (page - 1) * pastePageSize;
  return cells
    .slice(start, start + pastePageSize)
    .map(({ label, before, edit, error }) => {
      const skip = !clearBlanks && !edit.value;
      return {
        key: `${edit.row}:${edit.key}`,
        label,
        before,
        after: skip ? "変更なし" : edit.value || "消去",
        error: skip ? undefined : error,
      };
    });
}
