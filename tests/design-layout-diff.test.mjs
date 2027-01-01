import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const load = (name) =>
  loadTypeScript(
    new URL(`../features/specifications/lib/${name}.ts`, import.meta.url),
  );
const { diffHtml, resolveClasses } = load("html-diff");
const { diffWireframes } = load("wireframe-diff");

const node = (tag, text = "", children = [], attributes = []) => ({
  tag,
  text,
  children,
  attributes,
});
const marked = (before, after) => {
  const result = diffHtml(before, after);
  return {
    marks: [...result.marks].map(([item, mark]) => `${mark}:${item.text}`),
    styleOnly: result.styleOnly,
    crowded: result.crowded,
  };
};

test("HTMLは増えた・消えた・文言が違う要素だけに枠を付ける", () => {
  const row = (...names) =>
    node(
      "DIV",
      "",
      names.map((name) => node("BUTTON", name)),
    );
  assert.deepEqual(
    marked(row("店舗", "検索"), row("店舗", "検索", "欠品だけ")).marks,
    ["added:欠品だけ"],
  );
  assert.deepEqual(marked(row("店舗", "検索"), row("検索")).marks, [
    "removed:店舗",
  ]);
  const changed = marked(row("店舗", "検索"), row("店舗", "絞り込む"));
  assert.deepEqual(changed.marks.sort(), ["changed:検索", "changed:絞り込む"]);
});

test("HTMLの見た目の変更は、場所を絞れるときだけ枠を付ける", () => {
  const box = (boxClass, textClass) =>
    node(
      "DIV",
      "",
      [node("P", "同じ文言", [], [["class", textClass]])],
      [["class", boxClass]],
    );
  const whole = marked(box("wide", "a"), box("narrow", "a"));
  assert.deepEqual(whole.marks, []);
  assert.equal(whole.styleOnly, true);
  assert.deepEqual(marked(box("wide", "a"), box("wide", "b")).marks, [
    "changed:同じ文言",
    "changed:同じ文言",
  ]);
});

test("HTMLの全体を作り直したときは、枠を付けずに知らせる", () => {
  const page = (prefix) =>
    node(
      "DIV",
      "",
      Array.from({ length: 20 }, (_, index) => node("P", `${prefix}${index}`)),
    );
  assert.equal(marked(page("前"), page("後")).crowded, true);
});

test("HTMLのクラス名は、連番の違いではなくCSSの中身で比べる", () => {
  const before = resolveClasses(
    ".a1{color:red} .b2 .a1:hover{top:0} @media (max-width:9px){.a1{left:0}}",
  );
  const after = resolveClasses(
    "/* 注釈 */.a2{color:red}.b3 .a2:hover{top:0}@media (max-width:9px){.a2{left:0}} .c{color:blue}",
  );
  assert.equal(before("a1"), after("a2  unknown"));
  assert.notEqual(before("a1"), after("a2 c"));
});

const part = (id, name, y, extra = {}) => ({
  id,
  kind: "text",
  name,
  x: 0,
  y,
  width: 160,
  height: 40,
  ...extra,
});
const board = (...components) => ({ id: "b", name: "基本", components });
const wire = (before, after, ...names) => {
  const result = diffWireframes(before, after, ...names);
  const list = (side) => [...side.parts, ...side.cells].sort();
  return {
    before: list(result.before),
    after: list(result.after),
    count: result.count,
    shifted: result.shifted,
  };
};

test("ワイヤーフレームは、IDが付け直されても同じ部品を対応付ける", () => {
  const result = wire(
    board(
      part("1", "見出し", 0),
      part("2", "検索", 60),
      part("3", "一覧", 120),
    ),
    board(
      part("1", "一覧", 120),
      part("2", "見出し", 0),
      part("9", "検索", 60),
    ),
  );
  assert.deepEqual(result, { before: [], after: [], count: 0, shifted: 0 });
});

test("ワイヤーフレームは、押し下げられただけの部品に枠を付けない", () => {
  const result = wire(
    board(
      part("1", "見出し", 0),
      part("2", "検索", 60),
      part("3", "一覧", 120),
    ),
    board(
      part("1", "見出し", 0),
      part("4", "お知らせ", 60),
      part("2", "検索", 120),
      part("3", "一覧", 180),
    ),
  );
  assert.deepEqual(result.after, [["4", "added"]]);
  assert.deepEqual(result.before, []);
  assert.equal(result.shifted, 2);
});

test("表は、変わったセルと増えた列まで枠を絞る", () => {
  const table = (rows) =>
    board(part("t", "在庫", 0, { kind: "table", table_rows: rows }));
  const result = wire(
    table([
      ["商品", "在庫数"],
      ["商品A", "3"],
    ]),
    table([
      ["商品", "在庫数", "入荷日"],
      ["商品A", "5", "1/12"],
    ]),
  );
  assert.deepEqual(result.before, [["t/1/1", "changed"]]);
  assert.deepEqual(result.after, [
    ["t/0/2", "added"],
    ["t/1/1", "changed"],
    ["t/1/2", "added"],
  ]);
});

test("項目とつながる部品は、画面に出る項目名で比べる", () => {
  const linked = (name) => board(part("1", name, 0, { field_id: "f1" }));
  const names = (value) => new Map([["f1", value]]);
  assert.equal(
    wire(linked("旧"), linked("新"), names("店舗"), names("店舗")).count,
    0,
  );
  assert.deepEqual(
    wire(linked("同じ"), linked("同じ"), names("店舗"), names("拠点")).after,
    [["1", "changed"]],
  );
});

test("入れ子の部品は入れ物の中の位置で比べ、入れ物の名前は変更にしない", () => {
  const nested = (name, y, ...children) =>
    board(
      part("box", name, y, { kind: "container", width: 400, height: 300 }),
      ...children.map((item) => ({ ...item, parent_id: "box" })),
    );
  const before = nested("枠", 0, part("1", "店舗", 10), part("2", "検索", 60));
  const renamed = wire(
    before,
    nested("別の枠", 0, part("1", "店舗", 10), part("2", "検索", 60)),
  );
  assert.equal(renamed.count, 0);
  const added = wire(
    before,
    nested(
      "枠",
      0,
      part("1", "店舗", 10),
      part("2", "検索", 60),
      part("3", "欠品だけ", 110),
    ),
  );
  assert.deepEqual(added.after, [["3", "added"]]);
  assert.deepEqual(added.before, []);
});

test("置いた共通部品を更新したときも、文言が変わった部品だけを示す", () => {
  const pinned = (version, name) =>
    board(
      part("p", "ヘッダー", 0, {
        kind: "container",
        part_pin: { part_id: "x", version },
      }),
      part("p1", name, 4, { parent_id: "p" }),
      part("2", "本文", 80),
    );
  const result = wire(pinned(1, "ログアウト"), pinned(2, "サインアウト"));
  assert.deepEqual(result.after, [["p1", "changed"]]);
  assert.equal(result.count, 1);
});
