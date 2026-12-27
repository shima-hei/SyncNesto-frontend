import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScript } from "./load-typescript.mjs";

const { matrixPasteError, pastePage, reviewDesignPaste } = loadTypeScript(
  new URL("../features/test-designs/lib/design-paste.ts", import.meta.url),
);
const row = { id: "a", values: { code: "T001", feature: "旧" } };
const columns = [{ key: "code", readOnly: true }, { key: "feature" }];
const grid = {
  rows: [row],
  columns,
  sheet: "items",
  appendRow: true,
  layout: {},
};

test("101セル目の保護列と空欄を全体で判定し、対象・入力・理由をページ間で保持する", () => {
  const cells = Array.from({ length: 52 }, (_, i) =>
    ["code", "feature"].map((key) => ({
      rowId: i === 0 ? "a" : undefined,
      edit: {
        row: i,
        key,
        value: key === "feature" ? "新" + i : i === 50 ? "入力不可" : "",
      },
      label: i + 1 + "行目 " + key,
      before: i === 0 ? row.values[key] : "",
      error: key === "code" ? "保護列" : undefined,
    })),
  ).flat();
  const { targets, errors, stale } = reviewDesignPaste(
    { ...grid, cells },
    false,
  );
  assert.equal(stale, false);
  assert.equal(targets.length, 53);
  assert.deepEqual(errors, [cells[100]]);
  assert.equal(pastePage(cells, 1, false).length, 100);
  assert.equal(pastePage(cells, 1, false)[0].error, undefined);
  assert.equal(pastePage(cells, 1, false)[0].after, "変更なし");
  const page = pastePage(cells, 2, false);
  assert.equal(page.length, 4);
  assert.deepEqual(page[0], pastePage(errors, 1, false)[0]);
  assert.equal(page[0].error, "保護列");
  assert.equal(page[0].after, "入力不可");
  assert.equal(page[1].key, "50:feature");
  assert.equal(reviewDesignPaste({ ...grid, cells }, true).errors.length, 52);
  assert.equal(pastePage(cells, 1, true)[0].error, "保護列");
});

test("表示外でもID、変更前の値、書式、列の権限、選択肢、追記可否の変更で反映を止める", () => {
  const cells = Array.from({ length: 101 }, (_, i) => ({
    edit: { row: i, key: "feature", value: "新" },
    rowId: String(i),
    before: "旧",
  }));
  const rows = cells.map(({ rowId }) => ({ id: rowId, values: row.values }));
  const stale = (overrides) =>
    reviewDesignPaste({ ...grid, cells, rows, ...overrides }, false).stale;
  assert(!stale({ columns: [...columns].reverse() }));
  for (const change of [{ id: "別" }, { values: { feature: "更新" } }])
    assert(
      stale({ rows: [...rows.slice(0, 100), { ...rows[100], ...change }] }),
    );
  for (const change of [{ readOnly: true }, { options: ["旧"] }])
    assert(stale({ columns: [{ key: "feature", ...change }] }));
  assert(stale({ columns: [] }));
  assert(stale({ layout: { cells: { "items:100:feature": { bold: true } } } }));
  const append = {
    cells: [{ edit: { row: 101, key: "feature", value: "末尾" }, before: "" }],
  };
  assert(!stale(append));
  assert(stale({ ...append, appendRow: false }));
});

test("組み合わせ表では編集と同じ選択・解除記号を認め、未知の記号と水準のない行を区別する", () => {
  const level = { id: "l", groupStart: true, values: { factor: "分類" } };
  assert.equal(
    matrixPasteError({ ...level, groupStart: false }, "factor", "変更後"),
    undefined,
  );
  assert.match(matrixPasteError(level, "factor", ""), /空欄/);
  for (const mark of ["", "-", "○", "〇", "◯", "●", "⚫", "⚫︎", "1"])
    assert.equal(matrixPasteError(level, "p", mark), undefined);
  assert.match(matrixPasteError(level, "p", "×"), /○または●/);
  assert.match(matrixPasteError({ id: "factor:f" }, "p", "○"), /水準/);
  assert.match(matrixPasteError({ id: "expected:e" }, "level", ""), /空欄/);
});
