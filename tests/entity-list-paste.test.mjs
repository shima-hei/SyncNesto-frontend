import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { planEntityListPaste, titlePasteValue } = loadTypeScript(
  new URL("../lib/tables/entity-list-paste.ts", import.meta.url),
);
const rows = [
  { id: 9, version: 6, title: "元の名前" },
  { id: 6, version: 3, title: "同じ" },
];
const cell = (id, column, value) => ({
  address: { id, column },
  columnLabel: column,
  before: "保持する値",
  value,
});
const plan = (cells) =>
  planEntityListPaste(
    cells,
    rows,
    (row) => "#" + row.id + " · 版 " + row.version,
    (row, col, input) =>
      col === "title" ? titlePasteValue(row.title, input, 200) : undefined,
  );

test("a single valid title opens the editor with the original ID and version", () => {
  const name = "題".repeat(200);
  const p = plan([cell(9, "title", name)]);
  assert.equal(p.single, true);
  assert.deepEqual(p.changes, [{ row: rows[0], values: { title: name } }]);
  assert.equal(p.rows[0].label, "#9 · 版 6 · title");
  assert.equal(plan([cell(9, "title", name + "外")]).errorCount, 1);
});

test("blank and unchanged cells retain their positions alongside protected fields", () => {
  const p = plan([
    cell(9, "title", " 改訂 "),
    cell(9, "version", "7"),
    cell(6, "title", "同じ"),
    cell(6, "version", ""),
  ]);
  assert.deepEqual(
    [p.cellCount, p.blankCount, p.unchangedCount, p.errorCount, p.single],
    [4, 1, 1, 1, false],
  );
  assert.deepEqual(p.changes, [{ row: rows[0], values: { title: "改訂" } }]);
  assert.equal(p.rows[1].before, "保持する値");
  assert.equal(p.rows[1].after, "7");
});
