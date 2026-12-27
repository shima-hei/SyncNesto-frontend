import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { approvalRecovery } = loadTypeScript(
  new URL(
    "../features/fixed-approvals/lib/approval-recovery.ts",
    import.meta.url,
  ),
);
const pending = {
  id: "a",
  project_id: 1,
  scope_digest: "fixed",
  version: 1,
  status: "requested",
  can_decide: true,
  can_cancel: false,
};
const decision = {
  id: "a",
  projectId: 1,
  scope: "fixed",
  input: { decision: "approve", version: 1 },
};
const cancellation = { ...decision, input: { reason: "変更", version: 1 } };

test("未確定の判断・取消は同じ依頼・版・固定内容と各操作権限を照合する", () => {
  assert.equal(approvalRecovery(decision, pending), "review");
  assert.equal(approvalRecovery(cancellation, pending), "blocked");
  const requester = { ...pending, can_decide: false, can_cancel: true };
  assert.equal(approvalRecovery(cancellation, requester), "review");
  assert.equal(approvalRecovery(decision, requester), "blocked");
  assert.equal(
    approvalRecovery(decision, { ...pending, version: 2 }),
    "blocked",
  );
  for (const change of [
    { id: "b" },
    { scope_digest: "other" },
    { project_id: 2 },
    { version: 0 },
  ]) {
    assert.equal(
      approvalRecovery(decision, { ...pending, ...change }),
      "mismatch",
    );
  }
});

test("確定した記録は送信成功の推定も再操作もしない", () => {
  for (const status of [
    "approved",
    "approved_with_exceptions",
    "cancelled",
    "rejected",
  ]) {
    const current = { ...pending, version: 2, status };
    assert.equal(approvalRecovery(decision, current), "closed");
    assert.equal(approvalRecovery(cancellation, current), "closed");
    assert.equal(
      approvalRecovery(decision, { ...current, id: "different" }),
      "mismatch",
    );
  }
});
