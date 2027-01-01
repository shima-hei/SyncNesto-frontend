import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

const source = ts.transpileModule(
  fs.readFileSync(
    new URL("../features/audit-logs/lib/audit-log.ts", import.meta.url),
    "utf8",
  ),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } },
).outputText;
const loaded = { exports: {} };
new Function("module", "exports", source)(loaded, loaded.exports);
const { auditParams, EMPTY_FILTERS, EVENT_LABELS, eventLabel, resourceLabel } =
  loaded.exports;

test("監査の適用済み条件とページを主体別に保持し、不正な入力で上書きしない", () => {
  const entries = new Map();
  const mod = { exports: {} };
  new Function("module", "exports", "sessionStorage", source)(
    mod,
    mod.exports,
    {
      getItem: (key) => entries.get(key),
      setItem: (key, value) => entries.set(key, value),
      removeItem: (key) => entries.delete(key),
    },
  );
  const { applyAuditSearch, readAuditSearch } = mod.exports;
  const filters = { ...EMPTY_FILTERS, actor: "42", event: "future.action" };
  const applied = applyAuditSearch("a", filters, 500);
  assert.equal(applied.params.page, 500);
  assert.deepEqual(readAuditSearch("a"), applied);
  assert.deepEqual(readAuditSearch("b").applied, EMPTY_FILTERS);
  assert.throws(() => applyAuditSearch("a", filters, 501));
  assert.throws(() => applyAuditSearch("a", { ...filters, actor: "0" }));
  assert.deepEqual(readAuditSearch("a"), applied);
  applyAuditSearch("a", EMPTY_FILTERS);
  assert.equal(entries.size, 0);
  for (const saved of [
    "{",
    JSON.stringify({ ...filters, page: 501 }),
    JSON.stringify({ ...filters, page: 1, event: "x".repeat(101) }),
    JSON.stringify({ ...filters, page: 1, actor: 42 }),
  ]) {
    entries.set("a", saved);
    assert.deepEqual(readAuditSearch("a").params, auditParams(EMPTY_FILTERS));
  }
});

test("監査ログでケースの生成・実行結果の保存・設計内容の更新を区別する", () => {
  assert.equal(eventLabel("test_design.cases_generated"), "テストケース生成");
  assert.equal(eventLabel("test_design.case_updated"), "テスト実行結果の保存");
  assert.equal(
    eventLabel("test_design.case_refreshed"),
    "テストケースの設計内容更新",
  );
});

test("監査検索の終了日は、夏時間の切り替わる日でも翌日の現地午前0時になる", () => {
  const before = process.env.TZ;
  process.env.TZ = "America/New_York";
  try {
    const params = auditParams({
      ...EMPTY_FILTERS,
      from: "2026-03-08",
      to: "2026-03-08",
      actor: "12",
      project: "3",
      event: " task.updated ",
    });
    assert.equal(params.created_from, "2026-03-08T05:00:00.000Z");
    assert.equal(params.created_before, "2026-03-09T04:00:00.000Z");
    assert.equal(params.actor_user_id, 12);
    assert.equal(params.project_id, 3);
    assert.equal(params.event_type, "task.updated");
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
});

test("不正なID・存在しない日付・逆転した期間を送信せず、未知の操作種別も失わない", () => {
  for (const actor of ["0", "-1", "1e3", "2147483648"])
    assert.throws(() => auditParams({ ...EMPTY_FILTERS, actor }));
  assert.throws(() => auditParams({ ...EMPTY_FILTERS, from: "2026-02-30" }));
  assert.throws(() =>
    auditParams({ ...EMPTY_FILTERS, from: "2026-10-09", to: "2026-10-08" }),
  );
  assert.equal(auditParams(EMPTY_FILTERS).created_before, undefined);
  assert.equal(eventLabel("future.operation"), "future.operation");
  assert.equal(eventLabel("constructor"), "constructor");
});

test("操作種別は日本語名でも絞り込め、名前が重複して別の操作を指さない", () => {
  const labels = Object.values(EVENT_LABELS);
  assert.equal(new Set(labels).size, labels.length);
  for (const [code, label] of Object.entries(EVENT_LABELS)) {
    assert.match(label, /[ぁ-んァ-ヶ一-龥]/);
    assert.equal(
      auditParams({ ...EMPTY_FILTERS, event: ` ${label} ` }).event_type,
      code,
    );
  }
  assert.equal(
    auditParams({ ...EMPTY_FILTERS, event: "task.updated" }).event_type,
    "task.updated",
  );
});

test("対象は日本語の種類と番号で示し、未知の種類は記録のまま残す", () => {
  assert.equal(resourceLabel("document", "3"), "資料 #3");
  assert.equal(resourceLabel("design_review_request", null), "設計の承認依頼");
  assert.equal(resourceLabel(null, null), "対象なし");
  assert.equal(resourceLabel("future_item", "9"), "future_item #9");
});
