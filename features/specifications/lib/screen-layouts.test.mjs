import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const { outputText } = ts.transpileModule(
  readFileSync(new URL("./screen-layouts.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ESNext } },
);
const { layoutsForState } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);

const content = {
  mockups: [
    { id: "html", name: "基本表示" },
    { id: "html-dialog", name: "確認", state_id: "dialog" },
  ],
  artboards: [
    { id: "old", name: "旧案" },
    { id: "wire", name: "基本表示", state_id: null },
    { id: "wire-dialog", name: "確認", state_id: "dialog" },
  ],
  representative_preview: { kind: "html", target_id: "html" },
};
const ids = (value, state = "") =>
  layoutsForState(value, state).map((item) => `${item.kind}:${item.target_id}`);

test("代表がHTMLでも、同じ状態・同じ名前のワイヤーフレームへ切り替えられる", () => {
  assert.deepEqual(ids(content), ["wireframe:wire", "html:html"]);
  assert.deepEqual(ids(content, "dialog"), [
    "wireframe:wire-dialog",
    "html:html-dialog",
  ]);
});

test("対応するレイアウトがない場合は、別の状態のものを混ぜない", () => {
  assert.deepEqual(ids({ ...content, artboards: content.artboards.slice(2) }), [
    "html:html",
  ]);
  assert.deepEqual(ids(content, "missing"), []);
  assert.deepEqual(ids({ ...content, representative_preview: null }), []);
  const image = { kind: "image", target_id: "gone" };
  assert.deepEqual(ids({ ...content, representative_preview: image }), [
    "image:gone",
  ]);
});
