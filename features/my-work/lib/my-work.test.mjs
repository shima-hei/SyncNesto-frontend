import assert from "node:assert/strict";
import test from "node:test";

import {
  addDays,
  groupWork,
  planSpan,
  readWorkState,
  startOfWeek,
  workHref,
} from "./my-work.ts";

const today = "2026-12-31";
const read = (query) => readWorkState(new URLSearchParams(query));

test("期限の境目で区切り、空の区切りは出さない", () => {
  const groups = groupWork(
    ["2026-12-30", today, "2027-01-07", "2027-01-08", null].map((dueDate) => ({
      dueDate,
    })),
    today,
  );
  assert.deepEqual(
    groups.map((group) => [group.id, group.items[0].dueDate]),
    [
      ["overdue", "2026-12-30"],
      ["today", today],
      ["soon", "2027-01-07"],
      ["later", "2027-01-08"],
      ["none", null],
    ],
  );
  assert.deepEqual(
    groupWork([{ dueDate: today }], today).map((group) => group.id),
    ["today"],
  );
});

test("URLの不正な値は既定に戻し、開始日は月曜にそろえる", () => {
  assert.deepEqual(
    read("view=x&kind=y&project=-1&page=0&weeks=3&start=2026-02-30"),
    {
      view: "list",
      kind: undefined,
      projectId: null,
      page: 1,
      weeks: 2,
      start: null,
    },
  );
  assert.deepEqual(
    read("view=plan&kind=qa&project=7&page=2&weeks=4&start=2027-01-01"),
    {
      view: "plan",
      kind: "qa",
      projectId: 7,
      page: 2,
      weeks: 4,
      start: "2026-12-28",
    },
  );
  assert.equal(startOfWeek("2027-01-03"), "2026-12-28");
  assert.equal(addDays(today, 1), "2027-01-01");
  assert.equal(workHref({ kind: "qa", project: null }), "/my-work?kind=qa");
  assert.equal(workHref({ kind: null }), "/my-work");
});

test("予定の帯は期間の端で切り、開始日のない作業は期限の日に置く", () => {
  const span = (startDate, dueDate) =>
    planSpan({ startDate, dueDate }, "2026-12-28", 14);
  assert.deepEqual(span("2026-12-29", "2026-12-31"), {
    isBar: true,
    column: 2,
    endColumn: 5,
    continuesBefore: false,
    continuesAfter: false,
  });
  assert.deepEqual(span("2026-12-01", "2027-02-01"), {
    isBar: true,
    column: 1,
    endColumn: 15,
    continuesBefore: true,
    continuesAfter: true,
  });
  const due = span(null, "2027-01-10");
  assert.deepEqual([due.isBar, due.column, due.endColumn], [false, 14, 15]);
});
