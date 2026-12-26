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

export type ListSaveResult<Row, Values> = {
  saved: number;
  failure?: {
    change: { row: Row; values: Values };
    error: unknown;
    // 応答が不明な一括送信の範囲。未送信の行とは区別する。
    uncertainIds?: number[];
  };
};

// 書き込みは表示順に1件ずつ。先読みは次の1件だけで、結果は今回の貼り付け内に閉じる。
export async function saveListChanges<Row extends { id: number }, Values, Read>(
  changes: ListPastePlan<Row, Values>["changes"],
  save: (row: Row, values: Values, current?: Read) => Promise<unknown>,
  readForSave?: (id: number) => Promise<Read>,
  onSaved?: (count: number) => void,
): Promise<ListSaveResult<Row, Values>> {
  async function load(index: number) {
    const next = changes[index];
    try {
      return {
        current:
          next && readForSave ? await readForSave(next.row.id) : undefined,
      };
    } catch (error) {
      // 直前の書き込みが失敗した場合、次の行には進まない。
      return { error };
    }
  }
  let current = readForSave && load(0);
  for (const [index, change] of changes.entries()) {
    try {
      const result = await current;
      if (result && "error" in result) throw result.error;
      current = readForSave && load(index + 1);
      await save(change.row, change.values, result?.current);
    } catch (error) {
      return { saved: index, failure: { change, error } };
    }
    onSaved?.(index + 1);
  }
  return { saved: changes.length };
}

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
