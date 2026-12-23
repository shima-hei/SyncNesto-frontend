import assert from "node:assert/strict";
import test from "node:test";

import { attentionKinds, groupDue, itemDue } from "./project-attention.ts";

const today = "2026-12-22";
const group = (kind, total, oldest_due_date, dates) => ({
  kind,
  total,
  oldest_due_date,
  items: dates.map((due_date) => ({ due_date })),
});

test("a due date is late only from the following day", () => {
  assert.deepEqual(itemDue({ due_date: "2026-12-21" }, today), {
    text: "1日超過",
    overdue: true,
  });
  assert.deepEqual(itemDue({ due_date: today }, today), {
    text: "期限 12/22",
    overdue: false,
  });
  assert.equal(itemDue({ due_date: null }, today), null);
});

test("overdue kinds use the oldest date even when their rows are shown above", () => {
  assert.equal(
    groupDue(group("task_overdue", 12, "2026-12-10", []), today).text,
    "最長12日",
  );
  assert.equal(
    groupDue(group("qa_overdue", 1, "2026-12-18", []), today).text,
    "4日超過",
  );
  assert.equal(
    groupDue(group("task_blocked", 2, "2026-12-01", ["2026-12-25"]), today)
      .text,
    "期限 12/25",
  );
  assert.equal(
    groupDue(group("requirement_uncovered", 3, null, []), today),
    null,
  );
});

test("only lists that can be filtered by URL are described as filtered", () => {
  for (const [kind, { path, filtered }] of Object.entries(attentionKinds))
    assert.equal(path.includes("?"), filtered, kind);
});
