import { replaceEqualDeep } from "@tanstack/react-query";
import type { Design } from "./design";
import type { DesignDraft, PendingDesignSave } from "./draft";

function orderedRows<T extends { id: string; position?: number }>(
  rows: T[] = [],
  defaults?: Partial<T>,
) {
  return rows
    .map((row) => ({ position: 0, ...defaults, ...row }))
    .sort(
      (left, right) =>
        (left.position ?? 0) - (right.position ?? 0) ||
        left.id.localeCompare(right.id),
    );
}

function savedContent(design: Design) {
  // テスト設計APIの既定値と取得順をそろえ、保存対象のグラフ全体を比較する。
  return {
    name: design.name,
    description: design.description ?? "",
    pattern_tables: orderedRows(design.pattern_tables),
    items: orderedRows(design.items, {
      is_spacer: false,
      pattern_table_id: null,
      target_feature: "",
      viewpoint: "",
      content: "",
      preconditions: "",
      test_data: "",
      steps: "",
      expected_result: "",
      notes: "",
      custom_values: {},
    }),
    factors: orderedRows(design.factors, { table_id: null }),
    levels: orderedRows(design.levels),
    patterns: orderedRows(design.patterns, {
      description: "",
      notes: "",
      enabled: true,
      table_id: null,
    }),
    values: orderedRows(design.values, { level_id: null }),
    links: orderedRows(design.links),
    columns: orderedRows(design.columns),
    expected_values: orderedRows(design.expected_values, { table_id: null }),
    expected_selections: orderedRows(design.expected_selections),
    layout: {
      cells: Object.fromEntries(
        Object.entries(design.layout.cells ?? {}).map(([key, value]) => [
          key,
          {
            bold: false,
            align: "left",
            color: null,
            background: null,
            ...value,
          },
        ]),
      ),
      widths: design.layout.widths ?? {},
      heights: design.layout.heights ?? {},
    },
  };
}

export function hasSameDesignDraft(
  draft: DesignDraft,
  attempt: PendingDesignSave,
) {
  return (
    draft.baseVersion === attempt.baseVersion &&
    replaceEqualDeep(draft.design, attempt.design) === draft.design
  );
}

function sameDesignContent(left: Design, right: Design) {
  if (left.id !== right.id || left.project_id !== right.project_id)
    return false;
  const content = savedContent(left);
  return replaceEqualDeep(content, savedContent(right)) === content;
}

export function getDesignSaveResult(
  attempt: PendingDesignSave,
  latest: Design,
) {
  if (latest.version === attempt.baseVersion) return "unchanged";
  return latest.version > attempt.baseVersion &&
    sameDesignContent(attempt.design, latest)
    ? "saved"
    : "conflict";
}
