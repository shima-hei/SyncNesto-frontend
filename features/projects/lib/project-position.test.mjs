import assert from "node:assert/strict";
import test from "node:test";

import {
  datePercent,
  milestoneDaysText,
  monthTicks,
  nextMilestone,
  periodSpan,
  phasePeriod,
  positionHeadline,
  projectElapsed,
  projectEndText,
  timelineRange,
  visiblePhases,
} from "./project-position.ts";

const today = "2026-12-22";
let id = 0;
const phase = (name, start, end) => ({
  id: ++id,
  name,
  planned_start_date: start,
  planned_end_date: end,
  task_count: 0,
  completed_task_count: 0,
});

test("the headline names the phases whose planned period includes today", () => {
  const done = phase("設計", "2026-11-17", "2026-12-11");
  const build = phase("実装", "2026-12-08", "2027-01-29");
  const migrate = phase("移行", "2026-12-22", "2026-12-22");
  const train = phase("教育", "2026-12-01", "2026-12-22");
  const verify = phase("結合テスト", "2027-01-25", "2027-02-26");
  assert.equal(positionHeadline([done, build, verify], today), "実装の期間中");
  assert.equal(positionHeadline([build, migrate], today), "実装と移行の期間中");
  assert.equal(
    positionHeadline([build, migrate, train], today),
    "3つの工程が進行期間中",
  );
  assert.equal(
    positionHeadline([done, verify], today),
    "次は結合テスト（1/25から）",
  );
  assert.equal(
    positionHeadline([done], today),
    "すべての工程の予定期間を過ぎています",
  );
});

test("missing phases or dates are stated instead of guessed", () => {
  const empty = phase("未定", null, null);
  assert.equal(positionHeadline([], today), "工程が未設定です");
  assert.equal(positionHeadline([empty], today), "工程の予定日が未設定です");
  assert.equal(phasePeriod(empty), null);
  assert.deepEqual(phasePeriod(phase("期限だけ", null, "2026-12-25")), {
    start: "2026-12-25",
    end: "2026-12-25",
  });
  assert.deepEqual(phasePeriod(phase("逆順", "2027-01-10", "2027-01-05")), {
    start: "2027-01-05",
    end: "2027-01-10",
  });
  assert.equal(projectElapsed({ start_date: "2026-10-23" }, today), null);
  assert.equal(projectEndText(null, today), "案件の終了日は未設定です");
  assert.equal(timelineRange({}, [empty], [], today), null);
});

test("the end date is counted in days on both sides of today", () => {
  assert.equal(projectEndText("2027-03-22", today), "終了予定まで90日");
  assert.equal(projectEndText(today, today), "終了予定日は今日です");
  assert.equal(projectEndText("2026-12-19", today), "終了予定を3日超過");
  const project = { start_date: "2026-10-23", end_date: "2027-03-22" };
  assert.deepEqual(projectElapsed(project, today), { value: 60, total: 150 });
  assert.equal(projectElapsed(project, "2026-10-01").value, 0);
  assert.equal(projectElapsed(project, "2027-04-01").value, 150);
});

test("the next milestone is the nearest planned one from today", () => {
  const milestone = (title, target_date, status) => ({
    id: ++id,
    title,
    target_date,
    status,
  });
  const next = nextMilestone(
    [
      milestone("公開", "2027-03-19", "planned"),
      milestone("過ぎた予定", "2026-12-21", "planned"),
      milestone("中止", "2026-12-23", "cancelled"),
      milestone("顧客レビュー", "2027-01-15", "planned"),
    ],
    today,
  );
  assert.equal(next.title, "顧客レビュー");
  assert.equal(milestoneDaysText(next.target_date, today), "あと24日");
  assert.equal(milestoneDaysText(today, today), "今日");
  assert.equal(nextMilestone([], today), null);
});

test("more than six phases keep the nearest ones in their original order", () => {
  const phases = [
    phase("1", "2026-01-01", "2026-01-31"),
    phase("2", "2026-10-01", "2026-10-31"),
    phase("3", "2026-11-01", "2026-11-30"),
    phase("4", null, null),
    phase("5", "2026-12-01", "2026-12-31"),
    phase("6", "2027-01-01", "2027-01-31"),
    phase("7", "2027-02-01", "2027-02-28"),
    phase("8", "2027-03-01", "2027-03-31"),
  ];
  assert.deepEqual(
    visiblePhases(phases, today).map(({ name }) => name),
    ["2", "3", "5", "6", "7", "8"],
  );
  assert.equal(visiblePhases(phases.slice(0, 6), today).length, 6);
});

test("the timeline contains every date and places bars inside it", () => {
  const range = timelineRange(
    { start_date: "2026-10-23", end_date: "2026-12-19" },
    [phase("実装", "2026-10-01", "2026-12-10")],
    [{ id: 1, title: "公開", target_date: "2026-12-20", status: "planned" }],
    today,
  );
  assert.deepEqual(range, { start: "2026-10-01", end: today });
  assert.equal(datePercent(range, today), 100);
  const last = periodSpan(range, { start: today, end: today });
  assert.ok(last.left + last.width >= 100 && last.width >= 1);
  const whole = periodSpan(range, range);
  assert.deepEqual(whole, { left: 0, width: 100 });
});

test("month labels leave room for both ends and today", () => {
  const range = { start: "2026-10-23", end: "2027-03-22" };
  assert.deepEqual(
    monthTicks(range, today).map(({ label }) => label),
    ["12月", "2月", "3月"],
  );
  const long = monthTicks({ start: "2026-01-10", end: "2028-12-20" }, today);
  assert.ok(long.length <= 6 && long[0].label === "2026/7");
});
