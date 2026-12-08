import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { positionGanttRows, windowGanttRows } = loadTypeScript(
  new URL("../features/tasks/lib/gantt-row-window.ts", import.meta.url),
);

test("virtual rows retain their logical offsets as the viewport scrolls", () => {
  const rows = ["group", ...Array.from({ length: 1000 }, (_, id) => id)];
  rows.splice(11, 0, "create");
  const { positioned, totalHeight } = positionGanttRows(rows, (row) =>
    row === "group" ? 28 : row === "create" ? 112 : 33,
  );
  assert.equal(totalHeight, 33140);
  assert.deepEqual(positioned[12], {
    row: 10,
    top: 470,
    index: 12,
    height: 33,
  });

  const window = windowGanttRows(positioned, 16000, 600, new Set([11, 12]));
  assert(window.length < 45);
  assert.deepEqual(window.slice(0, 2), [positioned[11], positioned[12]]);
  assert(
    window.some(({ top, height }) => top <= 16000 && top + height > 16000),
  );
  assert(
    window.every((row, index) => !index || row.top > window[index - 1].top),
  );
  assert.equal(
    windowGanttRows(positioned, totalHeight - 600, 600, new Set()).at(-1).row,
    999,
  );
});
