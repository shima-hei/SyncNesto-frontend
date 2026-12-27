import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { requirementTargetRange, requirementTargets, requirementTarget } =
  loadTypeScript(
    new URL(
      "../features/projects/lib/activity-requirements.ts",
      import.meta.url,
    ),
  );

const item = {
  kind: "requirement",
  document_id: 5,
  target_id: "5",
  occurred_at: "2026-12-10T17:49:20.699493Z",
  action: "updated",
};
const row = {
  document_id: 5,
  target_id: 5,
  changed_at: item.occurred_at,
  action: "updated",
  target_type: "requirement",
};

test("only ID collisions need a lookup, bounded to one visible time range", () => {
  const others = [
    { ...item, kind: "task" },
    { ...item, target_id: "6" },
  ];
  assert.equal(requirementTargetRange(others), undefined);
  assert.deepEqual(requirementTargetRange([...others, item]), {
    document_id: 5,
    target_id: 5,
    changed_at_from: item.occurred_at,
    changed_at_to: item.occurred_at,
    page_size: 100,
  });
  const older = {
    ...item,
    target_id: "8",
    document_id: 8,
    occurred_at: "2026-12-10T17:49:20.699492Z",
  };
  assert.deepEqual(requirementTargetRange([item, ...others, older]), {
    changed_at_from: older.occurred_at,
    changed_at_to: item.occurred_at,
    page_size: 100,
  });
});

test("match exact times and actions without caching requirement content", () => {
  const doc = {
    ...row,
    target_type: "requirement_document",
    action: "approval_requested",
  };
  const targets = requirementTargets({
    total: 3,
    items: [
      { ...row, new_value: "private" },
      doc,
      { ...row, changed_at: "2026-12-10T17:49:20.699492Z" },
    ],
  });
  assert.deepEqual(targets[0], row);
  assert.equal(requirementTarget(item, targets), "requirement");
  assert.equal(
    requirementTarget({ ...item, action: "approval.requested" }, targets),
    "requirement_document",
  );
  assert.equal(
    requirementTarget({ ...item, document_id: 9 }, targets),
    undefined,
  );
});

test("never infer an individual requirement from missing, duplicate or truncated logs", () => {
  for (const result of [
    { items: [row], total: 2 },
    { items: [row, { ...row, target_type: "requirement_document" }], total: 2 },
    { items: [{ ...row, target_type: "requirement_comment" }], total: 1 },
  ]) {
    assert.equal(
      requirementTarget(item, requirementTargets(result)),
      undefined,
    );
  }
});
