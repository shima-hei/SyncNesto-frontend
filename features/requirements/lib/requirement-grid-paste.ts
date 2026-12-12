import type { EntityListPaste } from "@/components/shared/grids/entity-list-table";
import type { GridPastePreviewRow } from "@/components/shared/grids/grid-paste-preview";
import type {
  RequirementRead,
  RequirementDocumentRead,
} from "@/lib/api/generated/model";
import {
  getRequirementPriorityLabel,
  REQUIREMENT_PRIORITY_OPTIONS,
} from "../constants/requirement-options";

export type RequirementGridRow = RequirementRead | RequirementDocumentRead;
export type RequirementGridValues = { title?: string; priority?: string };
export type RequirementGridChange<Row> = {
  row: Row;
  values: RequirementGridValues;
};
export const requirementGridCode = (row: RequirementGridRow) =>
  "requirement_code" in row ? row.requirement_code : row.document_code;

export function planRequirementGridPaste<Row extends RequirementGridRow>(
  cells: EntityListPaste<string>["cells"],
  items: readonly Row[],
) {
  const byId = new Map(items.map((row) => [row.id, row]));
  const changes = new Map<number, RequirementGridChange<Row>>();
  const rows: GridPastePreviewRow[] = [];
  for (const {
    address: { id, column },
    value,
  } of cells) {
    const row = byId.get(id);
    const input = value.trim();
    if (!input) continue; // Neither a title nor a priority can be cleared.
    const key = id + ":" + column;
    const code = row ? requirementGridCode(row) : String(id);
    const change =
      changes.get(id) ??
      (row ? { row, values: {} as RequirementGridValues } : undefined);
    if (row && change && column === "title") {
      if (input === row.title) continue;
      const error =
        input.length > 255
          ? "名称は255文字までで入力してください。"
          : undefined;
      rows.push({
        key,
        label: code + " · 名称",
        before: row.title,
        after: input,
        error,
      });
      if (!error) {
        change.values.title = input;
        changes.set(id, change);
      }
    } else if (
      row &&
      change &&
      column === "priority" &&
      "requirement_code" in row
    ) {
      const priority = REQUIREMENT_PRIORITY_OPTIONS.find(({ value, label }) =>
        [value.toLowerCase(), label.toLowerCase()].includes(
          input.toLowerCase(),
        ),
      );
      if (priority && priority.value === row.priority) continue;
      rows.push({
        key,
        label: code + " · 優先度",
        before: getRequirementPriorityLabel(row.priority),
        after: priority?.label ?? input,
        error: priority ? undefined : "優先度の候補にない値です。",
      });
      if (priority) {
        change.values.priority = priority.value;
        changes.set(id, change);
      }
    } else {
      rows.push({
        key,
        label: code,
        before: "",
        after: input,
        error: "貼り付けで更新できない列です。",
      });
    }
  }
  return {
    rows,
    changes: Array.from(changes.values()),
    single: cells.length === 1 && changes.size === 1,
  };
}
