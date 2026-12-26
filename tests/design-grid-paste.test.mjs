import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScript } from "./load-typescript.mjs";
const { prepareDesignPaste, designClipboardValue } = loadTypeScript(
  new URL(
    "../features/specifications/lib/design-grid-paste.ts",
    import.meta.url,
  ),
);
const { toSpreadsheetTsv } = loadTypeScript(
  new URL("../lib/tables/tabular-text.ts", import.meta.url),
);

const rows = [
  {
    id: "a",
    name: "残す",
    identity: "always",
    nullable: true,
    data_type: "varchar",
    length: 12,
  },
  { id: "b", name: "変更前", nullable: false },
];
const columns = [
  { key: "name", label: "論理名" },
  { key: "identity", label: "主キー", displayOnly: true, format: () => "PK" },
  { key: "nullable", label: "NULL許容", type: "boolean" },
  {
    key: "data_type",
    label: "型",
    choices: [
      ["varchar", "文字列"],
      ["text", "テキスト"],
    ],
    format: () => "varchar(12)",
  },
  { key: "length", label: "長さ", type: "number" },
];
const current = { id: "a", column: "name" };
function plan(text, args = {}) {
  let count = 0;
  return prepareDesignPaste({
    text,
    rows,
    columns,
    current,
    create: () => ({ id: "c" + ++count, name: "", nullable: true }),
    limit: 100,
    ...args,
  });
}
test("設計表の保護列は位置を保持し、空欄を上書きするには明示的な選択が要る", () => {
  const p = plan("\t書換不可\tいいえ\tテキスト\t\r\n");
  assert.equal(p.hasBlanks, true);
  const { changes, updated } = p.preview(false);
  assert.match(changes[1].after, /保護列/);
  assert.deepEqual(updated, [
    { ...rows[0], nullable: false, data_type: "text" },
    rows[1],
  ]);
  assert.deepEqual(p.preview(true).updated, [
    { ...updated[0], name: "", length: null },
    rows[1],
  ]);
  assert.equal(rows[0].nullable, true);
  assert.equal(rows[0].name, "残す");
  assert.equal(plan("値\t\t").preview(true).updated, undefined);
});
test("不正な型、桁数、DBの値域、行数、欠けた矩形、IDの重複は一部も適用しない", () => {
  for (const input of [
    "ok\t-\t?",
    "ok\t-\t1\t未定義",
    "ok\t-\t1\ttext\t0",
    "ok\t-\t1\ttext\t10485761",
    "ok\n" + "名".repeat(201),
  ]) {
    const result = plan(input).preview(false);
    assert.equal(result.updated, undefined);
    assert.ok(result.changes.some((c) => c.error));
  }
  assert.throws(() => plan("1\n2\n3", { limit: 2 }), /範囲/);
  assert.throws(() => plan("1\n2\t3"), /列数/);
  assert.throws(() => plan("1", { rows: [rows[0], rows[0]] }), /行を特定/);
  assert.throws(() => plan("1", { rows: [{}] }), /行を特定/);
  assert.throws(() => plan("行\n".repeat(101), { limit: 250 }), /範囲/);
  assert.equal(plan("a\nb\n\nc").preview(false).updated, undefined);
});
test("選択の起点と表示列順に従い、確認中に追加行のIDを割り当て直さない", () => {
  const range = { anchor: current, end: current };
  const p = plan('新名称\t1\n"改行\nタブ\tを含む"\t0\n追加\tはい\n', {
    range,
    columns: [columns[0], columns[2]],
  });
  assert.deepEqual(p.preview(true).updated, p.preview(false).updated);
  assert.equal(p.preview(false).updated[1].name, "改行\nタブ\tを含む");
  assert.deepEqual(p.preview(false).updated[2], {
    id: "c1",
    name: "追加",
    nullable: true,
  });
  const many = plan("同じ名称", {
    range: { anchor: { id: "b", column: "name" }, end: current },
  });
  assert.deepEqual(
    many.preview(false).updated.map((x) => x.name),
    ["同じ名称", "同じ名称"],
  );
});
test("通常編集に渡すのは有効な単一セルだけ", () => {
  const at = (column) => ({ id: "a", column });
  assert.equal(
    plan("文字列", { current: at("data_type") }).single.value,
    "varchar",
  );
  assert.equal(
    plan("選択肢外", { current: at("data_type") }).single,
    undefined,
  );
  assert.equal(plan("PK", { current: at("identity") }).single, undefined);
  assert.equal(plan("").single, undefined);
  assert.equal(
    plan("値", { range: { anchor: current, end: { id: "b", column: "name" } } })
      .single,
    undefined,
  );
});
test("表計算向けの式保護と型・表示専用列の往復", () => {
  const row = { ...rows[0], name: "  =1+1" };
  const text = toSpreadsheetTsv([
    columns.map((col) => designClipboardValue(row, col)),
  ]);
  assert.equal(text, "'  =1+1\tPK\ttrue\tvarchar\t12");
  assert.deepEqual(plan(text).preview(false).updated[0], row);
});
