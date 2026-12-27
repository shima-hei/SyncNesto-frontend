import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "../../../tests/load-typescript.mjs";

const { screenSearchId, unclassifiedTreePage } = loadTypeScript(
  new URL("./screen-tree.ts", import.meta.url),
);

test("画面構成で有効な画面コードだけをIDで検索する", () => {
  assert.equal(screenSearchId("scr-0042"), 42);
  assert.equal(screenSearchId("SCR-2147483647"), 2147483647);
  for (const text of [
    "SCR-0",
    "SCR-2147483648",
    "42",
    "SCR-22 申込",
    "API-0042",
  ])
    assert.equal(screenSearchId(text), undefined);
});

test("未分類ツリーは取得した一覧の件数とページ幅を使い、行のIDと版を保つ", () => {
  const page = {
    total: 84,
    page: 1,
    page_size: 50,
    items: [{ id: 73, title: "検索", version: 11, groups: [] }],
  };
  const data = unclassifiedTreePage(page);
  assert.deepEqual(data, {
    nodes: [
      { id: 73, title: "検索", kind: "screen", version: 11, group_ids: [] },
    ],
    total: 84,
    next: 2,
  });
  assert.equal(unclassifiedTreePage({ ...page, page: 2 }).next, undefined);
  assert.equal(unclassifiedTreePage({ ...page, total: 50 }).next, undefined);
  assert.deepEqual(unclassifiedTreePage({ ...page, total: 0, items: [] }), {
    nodes: [],
    total: 0,
    next: undefined,
  });
});
