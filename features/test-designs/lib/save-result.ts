import { replaceEqualDeep } from "@tanstack/react-query";
import type {
  ExpectedSelectionPatch,
  ExpectedSelectionResult,
} from "@/lib/api/generated/model";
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

export function expectedSelectionPatch(
  saved: Design,
  design: Design,
): ExpectedSelectionPatch | null {
  const previous = new Map(
    (saved.expected_selections ?? []).map((row) => [row.id, row]),
  );
  const add: ExpectedSelectionPatch["add"] = [];
  for (const row of design.expected_selections ?? []) {
    const prior = previous.get(row.id);
    if (!prior) add.push(row);
    else if (replaceEqualDeep(prior, row) !== prior) return null;
    previous.delete(row.id);
  }
  if (!add.length && !previous.size) return null;
  // 版、設計書ID、自動採番、書式を含め、他の変更を差分保存で取り落とさない。
  const rest = { ...design, expected_selections: saved.expected_selections };
  if (replaceEqualDeep(saved, rest) !== saved) return null;
  return { version: saved.version, add, remove_ids: [...previous.keys()] };
}

export function mergeExpectedSelections(
  saved: Design,
  design: Design,
  result: ExpectedSelectionResult,
): Design {
  const expected = orderedRows(design.expected_selections);
  if (
    result.id !== saved.id ||
    result.project_id !== saved.project_id ||
    result.version !== saved.version + 1 ||
    !Array.isArray(result.expected_selections) ||
    replaceEqualDeep(expected, orderedRows(result.expected_selections)) !==
      expected
  )
    throw new Error("保存結果と期待値の選択が一致しません");
  return {
    ...saved,
    version: result.version,
    updated_at: result.updated_at,
    expected_selections: result.expected_selections,
  };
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
