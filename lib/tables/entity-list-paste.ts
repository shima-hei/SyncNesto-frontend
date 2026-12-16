import type { EntityListPaste } from "@/components/shared/grids/entity-list-table";
import type { GridPastePreviewRow } from "@/components/shared/grids/grid-paste-preview";
type CellValue<Values> = {
  before: string;
  after: string;
  error?: string;
  values?: Values;
};

export type ListPastePlan<Row, Values> = {
  rows: GridPastePreviewRow[];
  cellCount: number;
  blankCount: number;
  unchangedCount: number;
  errorCount: number;
  changes: Array<{ row: Row; values: Values }>;
  single: boolean;
};

export function titlePasteValue(
  title: string,
  input: string,
  maxLength: number,
) {
  if (input === title) return "unchanged" as const;
  return {
    before: title,
    after: input,
    ...(input.length > maxLength
      ? { error: "名称は" + maxLength + "文字までで入力してください。" }
      : { values: { title: input } }),
  };
}

export function planEntityListPaste<
  Row extends { id: number },
  Values extends object,
>(
  cells: EntityListPaste<string>["cells"],
  items: readonly Row[],
  labelFor: (row: Row) => string,
  parse: (
    row: Row,
    column: string,
    input: string,
  ) => CellValue<Values> | "unchanged" | undefined,
): ListPastePlan<Row, Values> {
  const byId = new Map(items.map((row) => [row.id, row]));
  const changes = new Map<number, { row: Row; values: Values }>();
  const rows: GridPastePreviewRow[] = [];
  let blankCount = 0;
  let unchangedCount = 0;
  for (const {
    address: { id, column },
    value,
    before,
    columnLabel,
  } of cells) {
    const row = byId.get(id);
    const input = value.trim();
    if (!input) {
      blankCount++;
      continue;
    }
    const key = id + ":" + column;
    const code = row ? labelFor(row) : String(id);
    const label = code + " · " + columnLabel;
    const edit = row && parse(row, column, input);
    if (edit === "unchanged") {
      unchangedCount++;
      continue;
    }
    rows.push({
      key,
      label,
      before: edit?.before ?? before,
      after: edit?.after ?? input,
      error: edit ? edit.error : "貼り付けで更新できない列です。",
    });
    if (row && edit?.values && !edit.error) {
      changes.set(id, {
        row,
        values: { ...changes.get(id)?.values, ...edit.values },
      });
    }
  }
  return {
    rows,
    cellCount: cells.length,
    blankCount,
    unchangedCount,
    errorCount: rows.filter(({ error }) => error).length,
    changes: Array.from(changes.values()),
    single: cells.length === 1 && changes.size === 1,
  };
}
