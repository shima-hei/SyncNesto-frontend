import assert from "node:assert/strict";
import test from "node:test";

import {
  daysUntil,
  groupHomeWork,
  homeGreeting,
  mergeHomeWork,
  sumDueCounts,
} from "./home-work.ts";

const today = "2026-12-31";
const work = (kind, dueDate, id = 1) => ({
  key: `${kind}-${id}-${dueDate}`,
  kind,
  dueDate,
});
const keys = (items) => items.map((item) => `${item.kind}:${item.dueDate}`);

test("期限の早い順に合わせ、同じ期限は人を待たせている作業を先にする", () => {
  const merged = mergeHomeWork(
    [
      [work("task", "2026-12-30"), work("task", today), work("task", null)],
      [work("todo", "2026-12-29"), work("todo", today), work("qa", today)],
      [work("review", today), work("review", null)],
    ],
    10,
  );
  assert.deepEqual(keys(merged), [
    "todo:2026-12-29",
    "task:2026-12-30",
    `review:${today}`,
    `qa:${today}`,
    `task:${today}`,
    `todo:${today}`,
    "review:null",
    "task:null",
  ]);
});

test("どの種類も上限を超えるときも、全体の上位が正しい", () => {
  const list = (kind, offset) =>
    Array.from({ length: 12 }, (_, index) =>
      work(kind, `2026-11-${String(index * 2 + 1 + offset).padStart(2, "0")}`),
    );
  const all = [...list("task", 0), ...list("qa", 1)];
  const expected = all
    .map((item) => item.dueDate)
    .sort()
    .slice(0, 10);
  const merged = mergeHomeWork(
    [list("task", 0).slice(0, 10), list("qa", 1).slice(0, 10)],
    10,
  );
  assert.deepEqual(
    merged.map((item) => item.dueDate),
    expected,
  );
});

test("同じ種類・同じ期限ではAPIの並び（優先度順）を保つ", () => {
  const merged = mergeHomeWork(
    [[work("task", today, 9), work("task", today, 2)]],
    10,
  );
  assert.deepEqual(
    merged.map((item) => item.key),
    [`task-9-${today}`, `task-2-${today}`],
  );
});

test("昨日・今日・7日後・8日後・期限なしを正しい区切りに入れ、空の区切りは出さない", () => {
  const groups = groupHomeWork(
    ["2026-12-30", today, "2027-01-07", "2027-01-08", null].map((date) =>
      work("task", date),
    ),
    today,
  );
  assert.deepEqual(
    groups.map((group) => [group.id, group.items.map((item) => item.dueDate)]),
    [
      ["overdue", ["2026-12-30"]],
      ["today", [today]],
      ["soon", ["2027-01-07"]],
      ["later", ["2027-01-08", null]],
    ],
  );
  assert.deepEqual(
    groupHomeWork([work("task", today)], today).map((group) => group.id),
    ["today"],
  );
  assert.equal(daysUntil("2026-12-27", today), -4);
});

test("期限別の件数を種類をまたいで合計する", () => {
  const counts = (overdue, first, second, later) => ({
    overdue,
    days: [
      { date: today, count: first },
      { date: "2027-01-01", count: second },
    ],
    later_or_none: later,
  });
  assert.deepEqual(
    sumDueCounts([counts(1, 2, 0, 3), counts(2, 1, 4, 0)]),
    counts(3, 3, 4, 3),
  );
  assert.deepEqual(sumDueCounts([]), {
    overdue: 0,
    days: [],
    later_or_none: 0,
  });
});

test("あいさつは時刻の境目で切り替わる", () => {
  assert.deepEqual([4, 5, 10, 11, 17, 18].map(homeGreeting), [
    "お疲れさまです",
    "おはようございます",
    "おはようございます",
    "こんにちは",
    "こんにちは",
    "お疲れさまです",
  ]);
});
