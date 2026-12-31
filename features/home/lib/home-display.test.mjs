import assert from "node:assert/strict";
import test from "node:test";

import {
  formatCalendarDate,
  formatLongDate,
  formatWeekday,
  homeGreeting,
} from "./home-display.ts";

test("calendar dates retain their day in negative-offset browser environments", () => {
  const previous = process.env.TZ;
  process.env.TZ = "America/Los_Angeles";
  try {
    assert.equal(formatCalendarDate("2026-09-29"), "9/29");
    assert.equal(formatCalendarDate("2026-09-29", true), "9/29(火)");
    assert.equal(formatLongDate("2026-09-29"), "9月29日(火)");
    assert.equal(formatWeekday("2026-09-29"), "火");
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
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
