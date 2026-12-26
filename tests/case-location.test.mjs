import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const {
  caseDesignHref,
  caseListHref,
  progressCaseHref,
  runCaseIds,
  resolveSavedCase,
  issueOrigin,
  positiveCaseParameter,
} = loadTypeScript(
  new URL("../features/test-designs/lib/case-location.ts", import.meta.url),
);

test("Issueの起票元は表示中のケースと最新実行が一致するときだけ確定する", () => {
  const row = { id: "c1", executed_at: "2026-12-11T00:10:00Z" };
  const run = { id: "e1", case_id: row.id, executed_at: row.executed_at };
  const newer = { ...run, id: "e2", executed_at: "2026-12-11T00:20:00Z" };
  const empty = { ...row, executed_at: null };
  assert.equal(issueOrigin(row, [run]), run);
  assert.equal(issueOrigin(empty, []), null);
  assert.equal(issueOrigin(empty, undefined), undefined);
  assert.equal(issueOrigin(empty, [run]), undefined);
  assert.equal(issueOrigin(row, []), undefined);
  assert.equal(issueOrigin(row, [newer, run]), undefined);
  assert.equal(issueOrigin(row, [{ ...run, case_id: "c2" }]), undefined);
});

test("保存後は再取得したケースの版と移動先を照合し、古い一覧や別の候補で進めない", () => {
  const saved = { id: "a", version: 2, nextId: "b" };
  const current = { id: "a", version: 2, active: true };
  const next = { id: "b", version: 8, active: true };
  const other = { ...next, id: "c" };
  for (const rows of [undefined, [next], [{ ...current, version: 1 }, next]])
    assert.equal(resolveSavedCase(saved, rows).kind, "retry");
  for (const rows of [
    [current, other],
    [current, { ...next, active: false }, other],
  ])
    assert.equal(resolveSavedCase(saved, rows).kind, "unavailable");
  assert.equal(
    resolveSavedCase(saved, [{ ...current, version: 3 }, next]).kind,
    "changed",
  );
  assert.equal(resolveSavedCase(current, [current, next]).kind, "stay");
  assert.equal(resolveSavedCase(saved, [other, next, current]).next, next);
});

test("設計書の絞り込みと並び順は集計・ケース検索から戻るときも独立させる", () => {
  const path = "/projects/joined/1/test-cases";
  const selection = { query: "照合 & +/?#=資料", sort: "cases_desc" };
  const selected = caseDesignHref(path, selection, 42);
  const detail = progressCaseHref(1, 42, "item", {}, "one", selection);
  const next = caseListHref(detail, { query: "別条件" }, "two");
  const params = new URL(next, "https://example.invalid").searchParams;
  assert.deepEqual(Object.fromEntries(params), {
    design: "42",
    designQuery: selection.query,
    designSort: "cases_desc",
    case: "two",
    caseQuery: "別条件",
  });
  assert.equal(caseListHref(next, {}), selected);
  assert.equal(
    new URL(
      caseDesignHref(path, selection),
      "https://example.invalid",
    ).searchParams.has("design"),
    false,
  );
  assert.equal(caseDesignHref(path, { query: "", sort: "" }), path);
});
test("集計対象と関連Issueを絞った遷移でも別ケースの実行IDは引き継がない", () => {
  const detail = progressCaseHref(
    1,
    42,
    "item",
    { status: "failed", issueTaskId: 71 },
    "one",
  );
  const params = new URL(detail, "https://example.invalid").searchParams;
  assert.deepEqual(Object.fromEntries(params), {
    design: "42",
    case: "one",
    caseStatus: "failed",
    caseItem: "item",
    activeOnly: "1",
    issueTask: "71",
  });
  assert.equal(
    caseListHref(detail + "&execution=old", {}),
    "/projects/joined/1/test-cases?design=42",
  );
});
test("生成一覧は設計書のタブ・検索・ページを保って対象だけを切り替える", () => {
  const q = "条件 & +/#";
  const path = caseListHref(
    "/projects/joined/5/test-designs/7?tab=cases&execution=old&case=A",
    { query: q, page: 1, onlyStale: true, sort: "target_feature_desc" },
    "B",
  );
  assert.deepEqual(
    Object.fromEntries(new URL(path, "https://example.invalid").searchParams),
    {
      tab: "cases",
      case: "B",
      caseQuery: q,
      casePage: "2",
      stale: "1",
      caseSort: "target_feature_desc",
    },
  );
  assert.equal(
    caseListHref(path, {}),
    "/projects/joined/5/test-designs/7?tab=cases",
  );
  for (const v of ["-1", "2.5", "1e3", null, "0", "999999999999999999999"])
    assert.equal(positiveCaseParameter(v), undefined);
});
test("連続実行は絞った有効ケースに限定し、対象が外れた場合も別のケースに移らない", () => {
  const rows = [
    { id: "A", active: true },
    { id: "B", active: false },
    { id: "C", active: true },
  ];
  assert.deepEqual(runCaseIds(rows, "A"), ["A", "C"]);
  assert.deepEqual(runCaseIds(rows, "B"), ["A", "B", "C"]);
  assert.deepEqual(runCaseIds(rows, "D"), ["D"]);
});
