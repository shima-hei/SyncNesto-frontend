import { planGridPaste } from "@/lib/tables/grid-paste";
import type { GridAddress, GridRange } from "@/lib/tables/grid-geometry";

export type Row = { id?: string; name?: string };
export type Column<T> = {
  key: keyof T & string;
  label: string;
  choices?: readonly (readonly [string, string])[];
  type?: "text" | "number" | "boolean";
  nullable?: boolean;
  emptyLabel?: string;
  format?: (row: T) => string;
  displayOnly?: boolean;
};

export function applyDesignValue<T>(
  row: T,
  column: Column<T>,
  value: string,
): T {
  return {
    ...row,
    [column.key]:
      column.nullable && value === ""
        ? null
        : column.type === "boolean"
          ? /^(true|1|yes|はい|必須)$/i.test(value.trim())
          : column.type === "number"
            ? value === ""
              ? null
              : Number(value)
            : value,
  };
}

export function designClipboardValue<T>(row: T, column: Column<T>) {
  return column.displayOnly && column.format
    ? column.format(row)
    : String(row[column.key] ?? "");
}

// Mirrors SpecificationField, ScreenState, ProcessingStep and the database design schemas.
const textLimits = new Map(
  Object.entries({
    name: 200,
    logical_id: 100,
    ui_component: 100,
    data_type: 100,
    audience: 200,
    condition: 3000,
    physical_name: 63,
    default_value: 1000,
    logical_type: 100,
    logical_constraint: 3000,
    generated_expression: 3000,
    description: 5000,
    expression: 3000,
    predicate: 3000,
  }),
);
const numericLimits = new Map<string, [number, number]>([
  ["length", [1, 10485760]],
  ["precision", [1, 1000]],
  ["scale", [0, 1000]],
]);
function parseInput<T>(
  column: Column<T>,
  input: string,
): { value: string; error?: string } {
  const value = input.replace(/^'(?=[\s\uFEFF]*[=+@＝＋＠－-])/u, "");
  if (value === "") {
    if (column.type === "boolean" || (column.choices && !column.nullable))
      return { value, error: "空欄にできません。" };
    return { value };
  }
  if (column.choices) {
    const option = column.choices.find(
      ([id, label]) => id === value || label === value,
    );
    return option
      ? { value: option[0] }
      : { value, error: "選択肢にない値です。" };
  }
  if (
    column.type === "boolean" &&
    !/^(true|false|1|0|yes|no|はい|いいえ|必須|任意)$/i.test(value.trim())
  )
    return { value, error: "はい／いいえで指定してください。" };
  if (column.type === "number") {
    const [min, max] = numericLimits.get(column.key) ?? [
      0,
      Number.MAX_SAFE_INTEGER,
    ];
    if (
      !/^\d+$/.test(value.trim()) ||
      Number(value) < min ||
      Number(value) > max
    )
      return { value, error: min + "～" + max + "の整数を指定してください。" };
  }
  const limit = textLimits.get(column.key);
  if (limit && Array.from(value).length > limit)
    return { value, error: limit + "文字以内で指定してください。" };
  return { value };
}

export function prepareDesignPaste<T extends Row>({
  text,
  rows,
  columns,
  current,
  range,
  create,
  limit,
}: {
  text: string;
  rows: T[];
  columns: Column<T>[];
  current: GridAddress<string, string>;
  range?: GridRange<string, string>;
  create: () => T;
  limit: number;
}) {
  if (text.length > 500000) throw new Error("50万文字まで貼り付けられます。");
  const ids = rows.map((row) => row.id ?? "");
  if (
    !ids.includes(current.id) ||
    ids.includes("") ||
    new Set(ids).size !== ids.length
  )
    throw new Error("行を特定できません。最新の設計を確認してください。");
  // Real row IDs are UUIDs. Reserve only positions here, allocating new IDs once per preview.
  const positions = Array.from(
    { length: limit },
    (_, i) => ids[i] ?? "new:" + i,
  );
  const byKey = new Map<string, Column<T>>(
    columns.map((column) => [column.key, column]),
  );
  const single =
    range &&
    range.anchor.id === range.end.id &&
    range.anchor.column === range.end.column;
  const cells = planGridPaste(
    text,
    positions,
    [...byKey.keys()],
    current,
    single ? undefined : range,
    true,
  );
  const originals = [...rows];
  const items = cells.map(({ address, value: input }) => {
    const at = positions.indexOf(address.id);
    const column = byKey.get(address.column)!;
    const row = originals[at] ?? (originals[at] = create());
    const parsed = parseInput(column, input);
    return { at, column, input, row, parsed };
  });
  function preview(clearBlanks: boolean) {
    let changed = 0,
      invalid = false;
    const next = [...rows];
    const changes = items.map(({ at, column, input, row, parsed }) => {
      const before = designClipboardValue(row, column);
      const skipped = column.displayOnly
        ? "保護列・変更なし"
        : !input && !clearBlanks
          ? "空欄・変更なし"
          : undefined;
      const error = skipped ? undefined : parsed.error;
      const key = at + "/" + column.key;
      if (error) invalid = true;
      if (!skipped && !error) {
        const updated = applyDesignValue(next[at] ?? row, column, parsed.value);
        if (
          updated[column.key] !== row[column.key] &&
          !(at >= rows.length && !input)
        ) {
          next[at] = updated;
          changed++;
        } else if (at >= rows.length && input) {
          next[at] = updated;
          changed++;
        }
      }
      return {
        key,
        label:
          (at >= rows.length ? "新規 " : "") +
          (at + 1) +
          "行目 " +
          column.label,
        before: at >= rows.length ? "新規" : before,
        after: skipped ?? (input || "消去"),
        error,
      };
    });
    // Do not collapse an empty line or silently insert a blank row.
    for (let at = rows.length; at < originals.length; at++) {
      if (!next[at]) {
        const first = changes[items.findIndex((item) => item.at === at)];
        first.error ??= "新規行に反映する値がありません。";
        invalid = true;
      }
    }
    return { changes, updated: invalid || !changed ? undefined : next };
  }
  return {
    single:
      items.length === 1 &&
      items[0].input !== "" &&
      !items[0].column.displayOnly &&
      !items[0].parsed.error
        ? {
            at: items[0].at,
            column: items[0].column,
            value: items[0].parsed.value,
          }
        : undefined,
    hasBlanks: items.some(({ column, input }) => !column.displayOnly && !input),
    preview,
  };
}
