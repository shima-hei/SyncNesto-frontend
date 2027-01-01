import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const {
  implementationFilter,
  implementationLabel,
  implementationText,
  implementationValue,
  implementedResult,
} = loadTypeScript(
  new URL(
    "../features/specifications/lib/implementation-status.ts",
    import.meta.url,
  ),
);

test("実装状態の未設定と未知の値を、設定済みの状態と取り違えない", () => {
  assert.equal(implementationLabel("deprecated"), "廃止");
  assert.equal(implementationLabel(null), "未設定");
  assert.equal(implementationLabel(undefined), "未設定");
  assert.equal(implementationValue("implemented"), "implemented");
  for (const value of ["unset", "", "toString"])
    assert.equal(implementationValue(value), null);
});

test("URLの絞り込みは既知の値だけを使う", () => {
  for (const value of ["active", "unset", "deprecated", "needed", "planned"])
    assert.equal(implementationFilter(value), value);
  for (const value of [null, undefined, "", "approved", "toString"])
    assert.equal(implementationFilter(value), undefined);
});

test("改修予定は、実装済みの設計に変更点があるときだけ付ける", () => {
  const row = { id: 1, title: "在庫", version: 17, change_count: 6 };
  const planned = { ...row, implementation_status: "implemented" };
  assert.equal(implementationText(planned), "実装済み・改修予定");
  assert.equal(implementationText({ ...planned, change_count: 0 }), "実装済み");
  assert.equal(
    implementationText({ ...row, implementation_status: "deprecated" }),
    "廃止",
  );
  assert.equal(implementedResult(planned), "変更点 6件 → 実装済み（版17）");
  assert.equal(implementedResult(row), "未設定 → 実装済み（版17）");
});
