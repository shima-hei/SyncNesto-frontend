import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import ts from "typescript";
async function load(path) {
  const source = fs.readFileSync(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ES2022,
    },
  });
  return import(
    "data:text/javascript;base64," + Buffer.from(outputText).toString("base64")
  );
}
const design = await load("../features/specifications/lib/design-view.ts");
test("設計一覧と詳細でURLと下書き状態を解釈する", () => {
  assert.deepEqual(
    [null, "-3", "2.9", "100001"].map(design.designPage),
    [1, 1, 2, 100000],
  );
  assert.equal(design.defaultDesignTab("screen", "approved", false), "spec");
  assert.equal(design.defaultDesignTab("api", "draft", true), "usage");
  assert.deepEqual(
    design.screenListOrder(
      new URLSearchParams("screenDirection=x&grouped=0"),
      "desc",
      true,
    ),
    { direction: "asc", grouped: false },
  );
});
test("全体図と個別画面の復帰先、余白込みの描画範囲を保つ", () => {
  assert.equal(
    design.diagramScope("", undefined, false).contextKey,
    "overview",
  );
  assert.equal(design.diagramScope("a", 2, true).contextKey, "screen:2");
  assert.deepEqual(
    design.canvasExtent(
      [{ id: 1 }],
      () => ({ x: 780, y: 0 }),
      new Map([[1, { width: 100, height: 1 }]]),
    ),
    { width: 932, height: 520 },
  );
});
test("同名の利用者区分を識別子で区別する", () => {
  const states = [
    { name: "未入力", audience: "担当", audience_id: "a" },
    { audience: "担当", audience_id: "b" },
    {},
  ];
  assert.deepEqual(
    design.wireframePreview(states, true, "未入力", "b").previewRules,
    [states[1]],
  );
});
const planning = await load("../features/tasks/lib/planning-view.ts");
const grid = await load("../features/test-designs/lib/grid-window.ts");
test("閉じた工程とタスクを別々に扱い、編集中の廃止工程は表示する", () => {
  assert.deepEqual([...planning.closedPhaseKeys("shared,,2")], ["shared", "2"]);
  assert.deepEqual([...planning.closedTaskIds("1,2,1,")], [1, 2]);
  const phases = [{ id: 1 }, { id: 2, archived_at: "2026-01-01" }];
  assert.deepEqual(
    planning.phaseVisibility(phases, false, new Map([[2, {}]])),
    { activePhases: phases.slice(0, 1), visiblePhases: phases },
  );
});
test("見積の直リンクとケース絞り込み後の最終ページ", () => {
  const rows = [{ id: 1 }, { id: 2 }, { id: 3 }];
  assert.equal(planning.estimatePage(rows, null, 3, 2), 2);
  assert.equal(planning.estimatePage([], 9, null, 2), 1);
  assert.deepEqual(grid.caseWindow(rows, 9, 2), {
    currentPage: 1,
    visibleCases: [rows[2]],
  });
  assert.deepEqual(grid.clampCell({ row: 5, col: -2 }, 2, 0), {
    row: 1,
    col: 0,
  });
});

const departure = await load(
  "../features/specifications/lib/design-departure.ts",
);
test("離脱確認は未登録を飛ばし、取消後は確認しない", () => {
  const calls = [];
  const check = (n) => () => {
    calls.push(n);
    return n !== 2;
  };
  assert.equal(
    departure.canLeaveDesign(null, check(1), check(2), check(3)),
    false,
  );
  assert.deepEqual(calls, [1, 2]);
  assert.equal(departure.canLeaveDesign(null), true);
});
test("接続保存中は確認せず、指摘の取消時は接続を確認しない", () => {
  const seen = [];
  const ask = (message) => {
    seen.push(message);
    return false;
  };
  assert.equal(departure.canLeaveInspector(true, true, true, ask), false);
  assert.equal(departure.canLeaveInspector(false, true, true, ask), false);
  assert.deepEqual(seen, ["入力中の指摘を破棄しますか？"]);
  assert.equal(
    departure.canLeaveInspector(false, true, true, (message) => {
      seen.push(message);
      return true;
    }),
    true,
  );
  assert.equal(seen.at(-1), "編集中の接続を破棄しますか？");
});
