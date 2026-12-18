import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { guestHistoryKey, guestHistoryTarget, guestHistoryScope } =
  loadTypeScript(
    new URL(
      "../features/artifact-publications/lib/guest-history.ts",
      import.meta.url,
    ),
  );

test("ゲストの共有資料と判断依頼は同じ案件・参加世代・行に戻る", () => {
  const rows = [{ id: "current" }];
  const key = guestHistoryKey("current", "decisions", 2, "review:request");
  assert.deepEqual(guestHistoryTarget(key, rows), {
    id: "current",
    tab: "decisions",
    page: 2,
  });
  assert.notEqual(guestHistoryScope(2), guestHistoryScope(1));
  assert.notEqual(
    key,
    guestHistoryKey("current", "grants", 2, "review:request"),
  );
  assert.notEqual(
    key,
    guestHistoryKey("current", "decisions", 2, "formal_approval:request"),
  );
  assert.equal(guestHistoryTarget(key, [{ id: "new-generation" }]), undefined);
});

test("取得結果外の参加資格、未知のタブ、不正なページや行を復元しない", () => {
  for (const key of [
    "gone/grants/1/row",
    "key/other/1/row",
    "key/grants/0/row",
    "key/grants/1.1/row",
    "key/grants/2147483648/row",
    "key/grants/1/",
    "key/grants/1/a/b",
  ]) {
    assert.equal(guestHistoryTarget(key, [{ id: "key" }]), undefined);
  }
});
