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
