import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { implementationFilter, implementationLabel, implementationValue } =
  loadTypeScript(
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
  for (const value of ["active", "unset", "deprecated"])
    assert.equal(implementationFilter(value), value);
  for (const value of [null, undefined, "", "approved", "toString"])
    assert.equal(implementationFilter(value), undefined);
});
