import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";
const { orderList, parseListOrder } = loadTypeScript(
  new URL("../lib/tables/list-order.ts", import.meta.url),
);
const { listColumns } = loadTypeScript(
  new URL("../components/shared/grids/list-columns.ts", import.meta.url),
);
test("複合IDが異なる同番号の行を別々に並べ、コピーには表示項目だけを渡す", () => {
  const table = listColumns("page", {
    status: {
      label: "状態",
      width: 136,
      text: (row) => row.label,
      sortBy: (row) => row.priority,
      render: (row) => "[" + row.label + "]",
    },
  });
  const input = [
    { id: "a:1", label: "A", priority: 7, internal: "非表示" },
    { id: "b:1", label: "B", priority: 1, internal: "非表示" },
  ];
  const ordered = orderList(input, table.localOrder.fields, {
    key: "status",
    direction: "asc",
  });
  assert.deepEqual(
    ordered.map((row) => row.id),
    ["b:1", "a:1"],
  );
  assert.equal(table.renderCell(ordered[0], "status"), "[B]");
  assert.equal(table.clipboardValue(ordered[0], "status"), "B");
  assert.equal(table.localOrder.scope, "page");
});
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
test("列IDに含まれる下線と方向の区切りを区別し、登録済みの列だけを使う", () => {
  const columns = [{ key: "target_feature" }, { key: "target" }];
  assert.deepEqual(parseListOrder("target_feature_desc", columns), {
    key: "target_feature",
    direction: "desc",
  });
  assert.equal(parseListOrder("target_feature_asc_desc", columns), undefined);
  assert.equal(parseListOrder("target_feature_asc", [columns[1]]), undefined);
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
