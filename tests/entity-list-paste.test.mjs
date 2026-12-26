import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { planEntityListPaste, titlePasteValue, saveListChanges } =
  loadTypeScript(
    new URL("../lib/tables/entity-list-paste.ts", import.meta.url),
  );
const rows = [
  { id: 9, version: 6, title: "元の名前" },
  { id: 6, version: 3, title: "同じ" },
];
const cell = (id, column, value) => ({
  address: { id, column },
  columnLabel: column,
  before: "保持する値",
  value,
});
const plan = (cells) =>
  planEntityListPaste(
    cells,
    rows,
    (row) => "#" + row.id + " · 版 " + row.version,
    (row, col, input) =>
      col === "title" ? titlePasteValue(row.title, input, 200) : undefined,
  );

test("a single valid title opens the editor with the original ID and version", () => {
  const name = "題".repeat(200);
  const p = plan([cell(9, "title", name)]);
  assert.equal(p.single, true);
  assert.deepEqual(p.changes, [{ row: rows[0], values: { title: name } }]);
  assert.equal(p.rows[0].label, "#9 · 版 6 · title");
  assert.equal(plan([cell(9, "title", name + "外")]).errorCount, 1);
});

test("blank and unchanged cells retain their positions alongside protected fields", () => {
  const p = plan([
    cell(9, "title", " 改訂 "),
    cell(9, "version", "7"),
    cell(6, "title", "同じ"),
    cell(6, "version", ""),
  ]);
  assert.deepEqual(
    [p.cellCount, p.blankCount, p.unchangedCount, p.errorCount, p.single],
    [4, 1, 1, 1, false],
  );
  assert.deepEqual(p.changes, [{ row: rows[0], values: { title: "改訂" } }]);
  assert.equal(p.rows[1].before, "保持する値");
  assert.equal(p.rows[1].after, "7");
});

const changes = [9, 6, 3, 7].map((id) => ({
  row: { id },
  values: { title: "#" + id },
}));

test("read at most one row ahead, keep write order and count only confirmed writes", async () => {
  const events = [];
  const result = await saveListChanges(
    changes,
    async (row, values, current) => {
      assert.equal(row.id, current.id);
      assert.equal(values.title, "#" + row.id);
      events.push("write" + row.id);
      await Promise.resolve();
    },
    async (id) => {
      events.push("read" + id);
      return { id };
    },
    (count) => events.push("done" + count),
  );
  assert.deepEqual(result, { saved: 4 });
  assert.deepEqual(events, [
    "read9",
    "read6",
    "write9",
    "done1",
    "read3",
    "write6",
    "done2",
    "read7",
    "write3",
    "done3",
    "write7",
    "done4",
  ]);
});

test("stop at a failed read or the earlier failed write and never submit a later row", async () => {
  for (const rejectWrite of [false, true]) {
    const events = [];
    const result = await saveListChanges(
      changes,
      async ({ id }) => {
        events.push("write" + id);
        await Promise.resolve();
        if (rejectWrite && id === 6) throw new Error("conflict");
      },
      async (id) => {
        events.push("read" + id);
        if (id === 3) throw new Error("denied");
        return { id };
      },
    );
    assert.deepEqual(events, ["read9", "read6", "write9", "read3", "write6"]);
    assert.equal(result.saved, rejectWrite ? 1 : 2);
    assert.equal(result.failure.change, changes[result.saved]);
    assert.equal(
      result.failure.error.message,
      rejectWrite ? "conflict" : "denied",
    );
  }
});

test("lists without a preliminary read keep sequential saves and the original error", async () => {
  const done = [];
  const calls = [];
  const error = new Error("lost response");
  const result = await saveListChanges(
    changes,
    async ({ id }, values, current) => {
      assert.equal(current, undefined);
      calls.push([id, values.title]);
      if (id === 6) throw error;
    },
    undefined,
    (count) => done.push(count),
  );
  assert.deepEqual(calls, [
    [9, "#9"],
    [6, "#6"],
  ]);
  assert.deepEqual(done, [1]);
  assert.deepEqual(result, {
    saved: 1,
    failure: { change: changes[1], error },
  });
});
