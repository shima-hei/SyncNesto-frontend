import type { EntityListPaste } from "@/components/shared/grids/entity-list-table";
import {
  planEntityListPaste,
  titlePasteValue,
} from "@/lib/tables/entity-list-paste";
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
export const requirementGridCode = (row: RequirementGridRow) =>
  "requirement_code" in row ? row.requirement_code : row.document_code;

export function planRequirementGridPaste<Row extends RequirementGridRow>(
  cells: EntityListPaste<string>["cells"],
  items: readonly Row[],
) {
  return planEntityListPaste<Row, RequirementGridValues>(
    cells,
    items,
    requirementGridCode,
    (row, column, input) => {
      if (column === "title") return titlePasteValue(row.title, input, 255);
      if (column !== "priority" || !("requirement_code" in row))
        return undefined;
      const priority = REQUIREMENT_PRIORITY_OPTIONS.find(({ value, label }) =>
        [value.toLowerCase(), label.toLowerCase()].includes(
          input.toLowerCase(),
        ),
      );
      if (priority && priority.value === row.priority) return "unchanged";
      return {
        before: getRequirementPriorityLabel(row.priority),
        after: priority?.label ?? input,
        ...(priority
          ? { values: { priority: priority.value } }
          : { error: "優先度の候補にない値です。" }),
      };
    },
  );
}
