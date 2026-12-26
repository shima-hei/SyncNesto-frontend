import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScript } from "./load-typescript.mjs";

const { gridMenuTarget, getGridRectangle } = loadTypeScript(
  new URL("../lib/tables/grid-geometry.ts", import.meta.url),
);
const rows = [51, 10, 32];
const columns = ["name", "id", "other"];
const first = { id: 51, column: "name" };
const second = { id: 10, column: "id" };
const rect = getGridRectangle(rows, columns, { anchor: second, end: first });
const read = (address, selected = rect) =>
  gridMenuTarget(
    rows,
    columns,
    selected,
    address,
    (_, index) => ["名称", "番号", "備考"][index],
  );

test("右クリックしたセルの表示順と逆向き選択の寸法を使う", () => {
  assert.deepEqual(read(second), {
    label: "2行目 · 番号\n選択範囲 2行 × 2列",
    selected: true,
  });
  assert.deepEqual(read(first, null), {
    label: "1行目 · 名称",
    selected: false,
  });
});
test("選択外の行・列で範囲をコピーしない。非表示の対象には操作を出さない", () => {
  assert.deepEqual(read({ id: 32, column: "name" }), {
    label: "3行目 · 名称",
    selected: false,
  });
  assert.deepEqual(read({ id: 51, column: "other" }), {
    label: "1行目 · 備考",
    selected: false,
  });
  assert.equal(read({ id: 0, column: "id" }), undefined);
  assert.equal(read({ id: 10, column: "hidden" }), undefined);
});
