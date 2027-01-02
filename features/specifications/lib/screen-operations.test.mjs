import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const { outputText } = ts.transpileModule(
  readFileSync(new URL("./screen-operations.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ESNext } },
);
const { mockupSource, operationPins, sampleAreas, screenOperations } =
  await import(
    `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
  );

const mockup = {
  id: "html",
  html: "<button>保存</button>",
  css: "",
  width: 1280,
  height: 800,
};
const area = {
  id: "area",
  field_id: "save",
  target_id: "html",
  target_kind: "html",
  x: 0.1,
  y: 0.1,
  width: 0.1,
  height: 0.1,
  viewport_width: 1280,
  viewport_height: 800,
  source_fingerprint: "same",
};
const content = {
  actions: [
    { id: "open", name: "画面を開く", trigger: "画面を開いたとき" },
    {
      id: "submit",
      name: "保存する",
      trigger: "「保存」を押したとき",
      field_id: "save",
      steps: [
        {
          id: "check",
          kind: "validation",
          name: "入力を確認",
          on_failure: "ng",
        },
        { id: "api", kind: "api", name: "保存" },
        { id: "go", kind: "transition", name: "一覧", transition_id: "linked" },
        { id: "ng", kind: "message", name: "理由を表示する" },
      ],
    },
    { id: "old", name: "Read Item", trigger: "" },
    { id: "vague", name: "送信", trigger: "画面の操作" },
  ],
  transitions: [
    { id: "linked", target_id: 1 },
    { id: "owned", target_id: 2, event_id: "submit" },
    { id: "free", target_id: 3 },
  ],
};

test("失敗時だけの手順と画面遷移を、起きることから分ける", () => {
  const submit = screenOperations(content)[1];
  assert.equal(submit.number, 2);
  assert.deepEqual(
    submit.steps.map(({ id }) => id),
    ["check", "api"],
  );
  assert.deepEqual(
    submit.failures.map(({ id }) => id),
    ["ng"],
  );
  assert.deepEqual(
    submit.apis.map(({ id }) => id),
    ["api"],
  );
  assert.deepEqual(
    submit.transitions.map(({ id }) => id),
    ["linked", "owned"],
  );
});

test("きっかけが空か仮置きの操作を未完成とする", () => {
  assert.deepEqual(
    screenOperations(content).map(({ incomplete }) => incomplete),
    [false, false, true, true],
  );
});

test("番号は、位置を決めた時点と同じHTMLにだけ表示する", () => {
  const operations = screenOperations(content);
  const pins = (digest, change = {}) =>
    operationPins(mockup, digest, [{ ...area, ...change }], operations);
  assert.deepEqual(
    pins("same").map(({ operation }) => operation.id),
    ["submit"],
  );
  assert.equal(pins("changed").length, 0);
  assert.equal(pins(undefined).length, 0);
  assert.equal(pins("same", { viewport_height: 900 }).length, 0);
  assert.equal(pins("same", { target_id: "other" }).length, 0);
  assert.equal(pins("same", { scroll_y: 200 }).length, 0);
});

test("HTMLとCSSの境目を区別して照合する", () => {
  assert.notEqual(
    mockupSource({ html: "a", css: "b" }),
    mockupSource({ html: "ab", css: "" }),
  );
});

test("項目の番号は、操作がない項目にも付け、位置が古い領域には付けない", () => {
  const areas = [
    { ...area, id: "no-operation", field_id: "label" },
    { ...area, id: "stale", source_fingerprint: "old" },
    { ...area, id: "scrolled", scroll_y: 200 },
    { ...area, id: "other", target_id: "another" },
  ];
  assert.deepEqual(
    sampleAreas(mockup, "same", areas).map(({ id }) => id),
    ["no-operation"],
  );
  assert.deepEqual(sampleAreas(mockup, undefined, areas), []);
});
