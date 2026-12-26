import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScript } from "./load-typescript.mjs";

const { designMenuTarget, designMenuAction } = loadTypeScript(
  new URL("../features/test-designs/lib/design-menu.ts", import.meta.url),
);
const rows = ["r2", "r3", "r1"].map((id) => ({ id, values: {} }));
const columns = [
  { key: "code", label: "番号", readOnly: true },
  { key: "name", label: "名称" },
];
const rect = { top: 0, bottom: 1, left: 0, right: 1 };
const target = (row, col) => designMenuTarget(rows, columns, rect, row, col);

test("テスト設計で範囲内と範囲外、行見出しを現在の表示順で区別する", () => {
  assert.equal(target(1, 0).kind, "range");
  assert.deepEqual(target(1, 0).rect, rect);
  assert.equal(target(2, 1).label, "3行目 · 名称");
  assert.deepEqual(target(2, 1).rect, { top: 2, bottom: 2, left: 1, right: 1 });
  assert.deepEqual(target(1, "row").rect, {
    top: 1,
    bottom: 1,
    left: 0,
    right: 1,
  });
  assert.equal(target(1, 2), undefined);
  assert.equal(target(-1, "row"), undefined);
});

test("固定版と番号列を編集対象にせず、組み合わせの操作を水準・期待値に限る", () => {
  assert.equal(
    designMenuAction("items", rows[0], columns[0], false),
    undefined,
  );
  assert.equal(designMenuAction("items", rows[0], columns[1], true), undefined);
  assert.equal(designMenuAction("items", rows[0], columns[1], false), "edit");
  const action = (id, key, readOnly = false) =>
    designMenuAction("matrix", { id }, { key }, readOnly);
  assert.equal(action("expected:a", "factor"), undefined);
  assert.equal(action("factor:b", "pattern"), undefined);
  assert.equal(action("expected:a", "level"), "edit");
  assert.equal(action("expected:a", "pattern"), "toggle");
  assert.equal(action("r2", "pattern"), "toggle");
  assert.equal(action("r2", "pattern", true), undefined);
});
