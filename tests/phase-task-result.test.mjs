import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { isPhaseTransfer, phaseTaskResult } = loadTypeScript(
  new URL("../features/tasks/lib/phase-task-result.ts", import.meta.url),
);
const request = {
  tasks: [
    { id: 1, version: 4 },
    { id: 3, version: 7 },
  ],
  destination: { kind: "phase", phase_id: 24 },
};
const rows = request.tasks.map(({ id, version }) => ({
  id,
  version: version + 1,
  phase_scope: "phase",
  phase_id: 24,
  project_id: 17,
}));

test("復帰時は重複・範囲外・移動先不正の所属変更を取得に使わない", () => {
  const batch = Array.from({ length: 100 }, (_, i) => ({
    id: i + 1,
    version: 2,
  }));
  assert(isPhaseTransfer({ ...request, tasks: batch }));
  for (const tasks of [
    [],
    [...batch, { id: 200, version: 2 }],
    [batch[0], batch[0]],
    [{ id: 1, version: 0 }],
    [null],
  ])
    assert(!isPhaseTransfer({ ...request, tasks }));
  for (const destination of [
    { kind: "phase" },
    { kind: "shared", phase_id: 2 },
    { kind: "missing" },
  ])
    assert(!isPhaseTransfer({ ...request, destination }));
});

test("所属移動は全ID・案件・移動先・版を照合し、他の更新を成功に数えない", () => {
  const read = (first) => phaseTaskResult(17, request, [first, rows[1]]);
  assert.equal(read(rows[0]), "matched");
  assert.equal(read({ ...rows[0], version: 6 }), "changed");
  assert.equal(read({ ...rows[0], phase_id: 32 }), "changed");
  assert.equal(
    phaseTaskResult(
      17,
      request,
      rows.map((r) => ({ ...r, version: r.version - 1, phase_id: 20 })),
    ),
    "unchanged",
  );
  assert.throws(() => read({ ...rows[0], project_id: 18 }));
  assert.throws(() => read(rows[1]));
  assert.throws(() => phaseTaskResult(17, request, rows.slice(0, 1)));
  assert.equal(
    phaseTaskResult(
      17,
      { ...request, destination: { kind: "shared" } },
      rows.map((r) => ({ ...r, phase_scope: "shared", phase_id: null })),
    ),
    "matched",
  );
});
