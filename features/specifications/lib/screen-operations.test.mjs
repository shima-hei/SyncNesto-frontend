import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const { outputText } = ts.transpileModule(
  readFileSync(new URL("./screen-operations.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ESNext } },
);
const {
  mockupSource,
  sampleFrames,
  samplePosition,
  sampleRectangle,
  screenOperations,
} = await import(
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
    sampleFrames(mockup, digest, [{ ...area, ...change }], operations);
  assert.deepEqual(
    pins("same").map((frame) => frame.operations.map(({ id }) => id)),
    [["submit"]],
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

test("同じ項目の操作は1つの枠にまとめ、操作がない項目は番号なしの枠にする", () => {
  const operations = screenOperations({
    actions: [
      ...content.actions,
      { id: "again", name: "もう一度保存する", field_id: "save" },
    ],
  });
  const frames = sampleFrames(
    mockup,
    "same",
    [area, { ...area, id: "label", field_id: "label" }],
    operations,
  );
  assert.deepEqual(
    frames.map((frame) => frame.operations.map(({ number }) => number)),
    [[2, 5], []],
  );
});

test("位置が示せない理由を、古い登録・別の見本・未登録に分ける", () => {
  const other = { ...mockup, id: "other" };
  const position = (annotations) =>
    samplePosition("save", mockup, "same", annotations, [mockup, other]);
  assert.deepEqual(position([area]), {
    shown: [area],
    outdated: [],
    elsewhere: undefined,
  });
  const stale = { ...area, source_fingerprint: "old" };
  const elsewhere = { ...area, target_id: "other" };
  assert.deepEqual(position([stale, elsewhere]), {
    shown: [],
    outdated: [stale],
    elsewhere: undefined,
  });
  assert.equal(position([elsewhere]).elsewhere, other);
  assert.equal(position([{ ...area, field_id: "label" }]).elsewhere, undefined);
});

test("逆向きや見本の外へのドラッグも、見本の内側の範囲にする", () => {
  const drawn = sampleRectangle({ x: 0.7, y: 0.9 }, { x: 1.4, y: 0.2 });
  assert.equal(drawn.x, 0.7);
  assert.equal(drawn.y, 0.2);
  assert.ok(drawn.x + drawn.width <= 1.00000001);
  assert.ok(Math.abs(drawn.height - 0.7) < 1e-9);
});
