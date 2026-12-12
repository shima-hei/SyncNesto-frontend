import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";
const { orderList, parseListOrder } = loadTypeScript(
  new URL("../lib/tables/list-order.ts", import.meta.url),
);
const fields = [
  { key: "title", read: (row) => row.title },
  { key: "version", read: (row) => row.version },
];
const rows = Object.freeze([
  { id: 8, title: "設計10", version: 3 },
  { id: 12, title: "設計2", version: 12 },
  { id: 9, title: "設計2", version: 4 },
]);
test("一覧の並び順は表示中の行だけを並べ替え、同値の順・ID・取得済み配列を保持する", () => {
  const sort = (value) =>
    orderList(rows, fields, parseListOrder(value, fields)).map((row) => row.id);
  assert.deepEqual(sort("title_asc"), [12, 9, 8]);
  assert.deepEqual(sort("title_desc"), [8, 12, 9]);
  assert.deepEqual(sort("version_desc"), [12, 9, 8]);
  assert.deepEqual(
    rows.map((row) => row.id),
    [8, 12, 9],
  );
});
test("未指定と不正なURLの並び順は既定の取得順を保つ", () => {
  for (const value of [
    "",
    "title",
    "title_desc_other",
    "unknown_asc",
    "constructor_asc",
    "version_invalid",
  ]) {
    assert.equal(orderList(rows, fields, parseListOrder(value, fields)), rows);
  }
});
