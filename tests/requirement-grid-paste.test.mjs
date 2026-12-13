import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { planRequirementGridPaste } = loadTypeScript(
  new URL(
    "../features/requirements/lib/requirement-grid-paste.ts",
    import.meta.url,
  ),
);
const cell = (id, column, value, columnLabel = column, before = "") => ({
  address: { id, column },
  value,
  columnLabel,
  before,
});
const row = {
  id: 5,
  version: 7,
  requirement_code: "REQ-5",
  priority: "must",
  title: "現行",
};
const doc = { id: 12, version: 2, document_code: "DOC-12", title: "仕様" };

test("one versioned row combines name and priority without shifting across an empty column", () => {
  const plan = planRequirementGridPaste(
    [
      cell(5, "title", " 新名称 "),
      cell(5, "type", ""),
      cell(5, "priority", "Should"),
    ],
    [row],
  );
  assert.equal(plan.single, false);
  assert.deepEqual(plan.changes, [
    { row, values: { title: "新名称", priority: "should" } },
  ]);
  assert.deepEqual(
    plan.rows.map((r) => [r.before, r.after]),
    [
      ["現行", "新名称"],
      ["Must", "Should"],
    ],
  );
});

test("document names respect the length bound and protect other fields and missing rows", () => {
  const name = "名".repeat(255);
  assert.deepEqual(
    planRequirementGridPaste([cell(12, "title", name)], [doc]).changes,
    [{ row: doc, values: { title: name } }],
  );
  for (const c of [
    cell(12, "priority", "Must"),
    cell(12, "code", "DOC-2"),
    cell(12, "title", name + "名"),
    cell(9, "title", "欠落"),
  ]) {
    const plan = planRequirementGridPaste([c], [doc]);
    assert.equal(plan.single, false);
    assert(plan.rows[0].error);
    assert.deepEqual(plan.changes, []);
  }
  assert.deepEqual(
    planRequirementGridPaste(
      [cell(12, "title", " "), cell(5, "title", "現行")],
      [row, doc],
    ).changes,
    [],
  );
});

test("a mixed rectangle accounts for every cell and identifies protected values by column", () => {
  const plan = planRequirementGridPaste(
    [
      cell(5, "code", "X", "ID", "REQ-5"),
      cell(5, "title", "現行"),
      cell(5, "priority", "Must"),
      cell(6, "code", ""),
      cell(6, "title", "更新"),
      cell(6, "priority", "候補外"),
      cell(7, "code", " "),
      cell(7, "title", ""),
      cell(7, "priority", "Should"),
    ],
    [
      row,
      { ...row, id: 6, requirement_code: "REQ-6" },
      { ...row, id: 7, requirement_code: "REQ-7" },
    ],
  );
  assert.deepEqual(
    [
      plan.cellCount,
      plan.rows.length - plan.errorCount,
      plan.errorCount,
      plan.blankCount,
      plan.unchangedCount,
    ],
    [9, 2, 2, 3, 2],
  );
  assert.equal(plan.rows[0].label, "REQ-5 · ID");
  assert.equal(plan.rows[0].before, "REQ-5");
  assert.deepEqual(
    plan.changes.map(({ row, values }) => [row.id, values]),
    [
      [6, { title: "更新" }],
      [7, { priority: "should" }],
    ],
  );
});
