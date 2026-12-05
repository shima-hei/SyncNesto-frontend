import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import ts from "typescript";

const source = fileURLToPath(
  new URL("./screen-list-clipboard.ts", import.meta.url),
);
const root = resolve(dirname(source), "../../..");
const modules = new Map();

function load(file) {
  if (modules.has(file)) return modules.get(file).exports;
  const compiled = { exports: {} };
  modules.set(file, compiled);
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  new Function("module", "exports", "require", outputText)(
    compiled,
    compiled.exports,
    (name) =>
      load(
        name.startsWith("@/")
          ? resolve(root, name.slice(2) + ".ts")
          : resolve(dirname(file), name + ".ts"),
      ),
  );
  return compiled.exports;
}

const {
  copyScreenList,
  guessScreenDelimiter,
  mapScreenHeaders,
  mapScreenValues,
  parseScreenText,
} = load(source);
const row = {
  id: 617,
  title: "ログイン",
  route: "/before",
  screen_kind: "list",
  groups: [{ id: "parent", name: "店舗" }],
  assignee: { id: 1, name: "佐藤" },
};
const groups = [
  { id: "parent", name: "店舗" },
  { id: "child", parent_id: "parent", name: "登録" },
  { id: "other", name: "登録" },
];
const members = [
  { id: 1, name: "佐藤" },
  { id: 2, name: "佐藤" },
];
const lookup = { groups, members, blanks: "keep", membership: "" };

test("CSV preserves UTF-8 BOM, quoted commas, quotes, source lines and line breaks", () => {
  const text =
    '\uFEFF画面名,目的\r\n"商品, 一覧","1行目\r\n2行目 ""説明"""\r\n\r\n';
  assert.equal(guessScreenDelimiter(text), ",");
  assert.deepEqual(parseScreenText(text, ","), [
    { line: 1, values: ["画面名", "目的"] },
    { line: 2, values: ["商品, 一覧", '1行目\r\n2行目 "説明"'] },
  ]);
  assert.equal(guessScreenDelimiter("画面名,目的\t所属"), undefined);
  assert.throws(
    () => parseScreenText('名前\n"閉じない', ","),
    /引用符が閉じていません/,
  );
  assert.throws(() => parseScreenText("名前\u0000", ","), /制御文字/);
  assert.throws(() => parseScreenText("あ".repeat(800_000), ","), /2 MiB/);
});

test("Header mapping recognises explicitly identified rows and reserves unknown input", () => {
  assert.deepEqual(
    mapScreenHeaders(
      ["画面ID", "画面名", "assignee", "title", "constructor"],
      false,
    ),
    ["id", "title", "assignee", "", ""],
  );
  assert.deepEqual(mapScreenHeaders(["目的", "URL・識別子"], true), [
    "summary",
    "route",
  ]);
});

test("Blank paste preserves values unless a mutable field is explicitly cleared", () => {
  const blank = { line: 1, values: ["", ""] };
  const keep = mapScreenValues(blank, ["route", "assignee"], lookup, row);
  assert.deepEqual(keep.data, { id: 617, version: undefined });
  assert.equal(keep.changes.length, 0);
  const clear = mapScreenValues(
    blank,
    ["route", "assignee"],
    { ...lookup, blanks: "clear" },
    row,
  );
  assert.equal(clear.data.route, "");
  assert.equal(clear.data.assignee_id, null);
  assert.ok(
    mapScreenValues(
      { line: 1, values: [""] },
      ["title"],
      { ...lookup, blanks: "clear" },
      row,
    ).errors.length,
  );
  assert.deepEqual(
    parseScreenText("\t\n\t", "\t", false).map((item) => item.values),
    [
      ["", ""],
      ["", ""],
    ],
  );
});

test("Group paths disambiguate same names and additive updates preserve original membership", () => {
  const input = { line: 2, values: ["店舗 / 登録", "佐藤 (#2)"] };
  const mapped = mapScreenValues(
    input,
    ["groups", "assignee"],
    { ...lookup, membership: "add" },
    row,
  );
  assert.deepEqual(mapped.data.group_ids, ["parent", "child"]);
  assert.equal(mapped.data.assignee_id, 2);
  assert.equal(mapped.errors.length, 0);
  const ambiguous = mapScreenValues(
    { line: 2, values: ["登録", "佐藤"] },
    ["groups", "assignee"],
    lookup,
    row,
  );
  assert.equal(ambiguous.errors.length, 2);
});

test("Range copy omits headers, safely emits formula-like text and preserves quotes and newlines", () => {
  const changed = { ...row, title: '  =2+2\t"引用"\n次の行' };
  const range = copyScreenList([changed], ["title", "route"], false);
  assert.deepEqual(parseScreenText(range, "\t", false)[0].values, [
    "'" + changed.title,
    row.route,
  ]);
  assert.deepEqual(
    parseScreenText(copyScreenList([changed], ["id", "title"], true), "\t")[0]
      .values,
    ["画面ID", "画面名"],
  );
});
