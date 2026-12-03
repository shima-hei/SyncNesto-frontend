import assert from "node:assert/strict";
import test from "node:test";
import {
  clampSidebarWidth,
  createPeekTimer,
  peekDelays,
  sidebarMode,
} from "../components/shared/layout/context-sidebar-preference.ts";

test("narrow is temporary and desktop defaults follow the available width", () => {
  assert.equal(sidebarMode(true, false, "pinned"), "narrow");
  assert.equal(sidebarMode(false, false, "pinned"), "pinned");
  assert.equal(sidebarMode(false, true, "compact"), "compact");
  assert.equal(sidebarMode(false, false, undefined), "compact");
  assert.equal(sidebarMode(false, true, undefined), "pinned");
});

test("restored and resized widths are clamped to an operable range", () => {
  assert.equal(clampSidebarWidth(180), 200);
  assert.equal(clampSidebarWidth(350), 320);
  assert.equal(clampSidebarWidth(251.7), 252);
  assert.equal(clampSidebarWidth(Number.NaN), 232);
});

test("leaving or replacing a pending hover cancels the previous callback", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const timer = createPeekTimer();
  const calls = [];
  timer.after(peekDelays.open, () => calls.push("first"));
  t.mock.timers.tick(peekDelays.open - 1);
  assert.deepEqual(calls, []);
  timer.after(peekDelays.open, () => calls.push("second"));
  t.mock.timers.tick(peekDelays.open);
  assert.deepEqual(calls, ["second"]);
  timer.after(peekDelays.close, () => calls.push("close"));
  timer.cancel();
  t.mock.timers.tick(peekDelays.close);
  assert.deepEqual(calls, ["second"]);
});
