import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const { outputText } = ts.transpileModule(
  readFileSync(new URL("./screen-list-columns.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ESNext } },
);
const { defaultScreenColumns, layoutScreenColumns, readScreenColumnSettings } =
  await import(
    `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
  );

const visible = defaultScreenColumns.order.filter(
  (id) => !defaultScreenColumns.hidden.includes(id),
);

test("画面名と機能グループに余剰幅を配分する", () => {
  const layout = layoutScreenColumns(visible, {}, 1550);

  assert.equal(layout.width, 1550);
  assert.equal(layout.widths.get("title"), 516);
  assert.equal(layout.widths.get("groups"), 278);
});

test("幅が不足しても画面名と画面種別の幅を保つ", () => {
  const compact = layoutScreenColumns(visible, {}, 1070);
  const narrow = layoutScreenColumns(visible, {}, 620);

  assert.equal(compact.width, 1070);
  assert.equal(narrow.width, 1070);
  assert.equal(narrow.widths.get("title"), 280);
  assert.equal(narrow.widths.get("screen_kind"), 130);
});

test("保存済みの幅と固定・非表示設定を維持する", () => {
  const settings = readScreenColumnSettings(
    JSON.stringify({
      widths: { title: 230, id: 100 },
      hidden: ["assignee"],
      fixed: ["title"],
    }),
  );
  const layout = layoutScreenColumns(visible, settings.widths, 1550);

  assert.equal(layout.width, 1550);
  assert.equal(layout.widths.get("title"), 230);
  assert.equal(layout.widths.get("id"), 100);
  assert.deepEqual(settings.hidden, ["assignee"]);
  assert.deepEqual(settings.fixed, ["title"]);
});
