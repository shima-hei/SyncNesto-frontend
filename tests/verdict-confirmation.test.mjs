import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";
const { canConfirmVerdict } = loadTypeScript(
  new URL(
    "../features/requirement-verifications/lib/verdict-confirmation.ts",
    import.meta.url,
  ),
);
const row = {
  version: 2,
  review_version: 5,
  can_review: true,
  can_cancel: true,
  can_withdraw: false,
};
const confirmation = { kind: "decide", version: 2, reviewVersion: 5 };
test("判定の確定では表示後の依頼版・根拠の確認版・担当資格・入力可否を再照合する", () => {
  assert.ok(canConfirmVerdict(confirmation, row, true));
  for (const change of [
    { version: 3 },
    { review_version: 6 },
    { can_review: false },
  ])
    assert.equal(
      canConfirmVerdict(confirmation, { ...row, ...change }, true),
      false,
    );
  assert.equal(canConfirmVerdict(confirmation, row, false), false);
});
test("取消と撤回を区別し、確認中に変化した依頼には再送しない", () => {
  const cancel = { ...confirmation, kind: "cancel" };
  const withdraw = { ...confirmation, kind: "withdraw" };
  assert.ok(canConfirmVerdict(cancel, row, false));
  assert.equal(canConfirmVerdict(withdraw, row, false), false);
  const next = { ...row, can_cancel: false, can_withdraw: true, version: 3 };
  assert.equal(canConfirmVerdict(cancel, next, false), false);
  assert.equal(canConfirmVerdict(withdraw, next, false), false);
  assert.ok(canConfirmVerdict({ ...withdraw, version: 3 }, next, false));
});
