import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import { smartLinkPath } from "../lib/smart-links/reference.ts";

const source = ts.transpileModule(
  fs.readFileSync(
    new URL("../features/search/lib/search.ts", import.meta.url),
    "utf8",
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;
const loaded = { exports: {} };
new Function("module", "exports", "require", source)(
  loaded,
  loaded.exports,
  (path) => {
    if (path === "@/features/qa/lib/qa")
      return { qaDetailHref: (project, id) => `/p/${project}/qa/${id}` };
    if (path === "@/features/todos/lib/todo")
      return { todoListHref: (project) => `/p/${project}/todos` };
    assert.equal(path, "@/lib/smart-links/reference");
    return { smartLinkPath };
  },
);
const { readSearchState, searchHref, searchResultHref, matchingParts } =
  loaded.exports;

test("検索URLは語と条件を往復でき、ページ変更でも条件を失わない", () => {
  const state = readSearchState({
    q: "  認証%_\\ &?  ",
    category: "test",
    project_id: "7",
    page: "3",
  });
  const url = new URL(searchHref(state), "https://example.test");
  assert.deepEqual(
    readSearchState(Object.fromEntries(url.searchParams)),
    state,
  );
  assert.equal(state.q, "認証%_\\ &?");
  assert.equal(state.page, 3);
  const ordered = new URL(
    searchHref({ ...state, page: 4 }, "result_desc"),
    url,
  );
  assert.equal(ordered.searchParams.get("listSort"), "result_desc");
  assert.deepEqual(readSearchState(Object.fromEntries(ordered.searchParams)), {
    ...state,
    page: 4,
  });
  assert.equal(searchHref(state, "other_desc"), searchHref(state));
  assert.deepEqual(
    readSearchState({
      q: ["A", "B"],
      project_id: "1e3",
      page: "0",
      category: "users",
    }),
    { q: "", category: undefined, projectId: undefined, page: 1 },
  );
  assert.equal(readSearchState({ page: "501" }).page, 500);
  const limit = new URL(
    searchHref({ ...state, page: 501 }, "project_asc"),
    url,
  );
  assert.equal(limit.searchParams.get("page"), "500");
  assert.equal(limit.searchParams.get("listSort"), "project_asc");
  assert.deepEqual(readSearchState(Object.fromEntries(limit.searchParams)), {
    ...state,
    page: 500,
  });
});

test("要件・テスト項目・ケースは親の安定IDを含む詳細URLへ移動する", () => {
  const base = { project_id: 4, container_id: 8, id: "12" };
  assert.equal(
    searchResultHref({ ...base, kind: "requirement" }),
    "/projects/joined/4/requirements/8/items/12",
  );
  assert.equal(
    searchResultHref({ ...base, kind: "test_item", id: "uuid-123" }),
    "/projects/joined/4/test-designs/8?item=uuid-123",
  );
  assert.equal(
    searchResultHref({ ...base, kind: "test_case", id: "uuid-123" }),
    "/projects/joined/4/test-cases?design=8&case=uuid-123",
  );
});

test("Q&Aは詳細、ToDoは担当を絞らない一覧へ移動する", () => {
  const base = { project_id: 4, container_id: null, id: "12" };
  assert.equal(searchResultHref({ ...base, kind: "qa_item" }), "/p/4/qa/12");
  assert.equal(
    searchResultHref({ ...base, kind: "todo" }),
    "/p/4/todos?assignee=all&todo=12",
  );
});

test("一致表示は正規表現の特殊文字やHTMLを文字列のまま扱う", () => {
  for (const q of [".*", "[x]", "\\", "<script>"]) {
    const text = `前 ${q} 後`;
    const parts = matchingParts(text, q);
    assert.equal(parts.map((p) => p.text).join(""), text);
    assert.deepEqual(
      parts.filter((p) => p.match).map((p) => p.text),
      [q],
    );
  }
  assert.deepEqual(
    matchingParts("Login login", "LOGIN")
      .filter((p) => p.match)
      .map((p) => p.text),
    ["Login", "login"],
  );
});
