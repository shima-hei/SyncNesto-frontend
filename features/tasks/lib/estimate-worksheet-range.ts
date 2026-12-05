import { getGridRectangle } from "../../../lib/tables/grid-geometry";
import { toTsv as serializeTsv } from "../../../lib/tables/tabular-text";
import type { SheetField } from "./estimate-worksheet";

export type CellAddress = { id: number; field: SheetField };
export function bounds<Field extends string>(
  rows: number[],
  fields: readonly Field[],
  anchor: { id: number; field: Field },
  end: { id: number; field: Field },
) {
  return getGridRectangle(rows, fields, {
    anchor: { id: anchor.id, column: anchor.field },
    end: { id: end.id, column: end.field },
  });
}

export function toTsv(rows: string[][]) {
  return serializeTsv(rows.map((row) => row.map((value) => ({ value }))));
}

export function fromTsv(source: string): string[][] {
  const text = source.replace(/\r\n?/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted && ch === '"' && text[i + 1] === '"') {
      cell += '"';
      i++;
      continue;
    }
    if (ch === '"' && (quoted || !cell)) {
      quoted = !quoted;
      continue;
    }
    if (!quoted && (ch === "\t" || ch === "\n")) {
      row.push(cell);
      cell = "";
      if (ch === "\n") {
        rows.push(row);
        row = [];
      }
    } else cell += ch;
  }
  if (quoted) throw new Error("貼り付け内容の引用符を確認してください。");
  if (cell || row.length || !rows.length || !text.endsWith("\n")) {
    row.push(cell);
    rows.push(row);
  }
  if (rows.some((r) => r.length !== rows[0].length))
    throw new Error("列数が揃った範囲を貼り付けてください。");
  return rows;
}
