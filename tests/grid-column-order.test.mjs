import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { orderedGridColumnIds: order } = loadTypeScript(
  new URL("../lib/tables/grid-column-order.ts", import.meta.url),
);
const { fitGridColumnWidths: fit } = loadTypeScript(
  new URL("../lib/tables/grid-column-width.ts", import.meta.url),
);

const total = (ids, widths) => ids.reduce((sum, id) => sum + widths[id], 0);

test("余白は表示中のパス列に加え、非表示時のみ名称列に加える", () => {
  const widths = { id: 112, title: 245, path: 260 };
  const fields = ["id", "title", "path"];
  const fill = ["path", "title"];
  const initial = (id) => widths[id];
  assert.deepEqual(
    fit(widths, fields, fill, 858, () => false, initial),
    { ...widths, path: 501 },
  );
  assert.deepEqual(
    fit(widths, ["id", "title"], fill, 600, () => false, initial),
    { ...widths, title: 488 },
  );
  assert.deepEqual(
    fit(widths, fields, fill, 320, () => false, initial),
    widths,
  );
});

test("列幅を手で変えても表の右端に隙間を残さず、指定幅は縮めない", () => {
  const widths = { id: 112, title: 245, version: 80, updated: 160 };
  const fields = ["id", "title", "version", "updated"];
  const initial = (id) => widths[id];
  const cases = [
    { set: {}, takes: "updated" },
    { set: { title: 200 }, takes: "updated" },
    { set: { updated: 90 }, takes: "version" },
    { set: { version: 72, updated: 90 }, takes: "title" },
    { set: { title: 200, version: 72, updated: 90 }, takes: "updated" },
  ];
  for (const available of [900, 1200, 1700]) {
    for (const { set, takes } of cases) {
      const requested = { ...widths, ...set };
      const next = fit(
        requested,
        fields,
        ["title"],
        available,
        (id) => id in set,
        initial,
      );
      assert.equal(total(fields, next), available);
      for (const id of fields.filter((id) => id !== takes && id !== "title"))
        assert.equal(next[id], requested[id]);
      if ("title" in set) assert.equal(next.title, set.title);
    }
  }
});

test("後方の列幅を変えても、手前の境界は動かさない", () => {
  const widths = { id: 112, title: 245, version: 80, updated: 160 };
  const fields = ["id", "title", "version", "updated"];
  const initial = (id) => widths[id];
  const base = fit(widths, fields, ["title"], 900, () => false, initial);
  for (const version of [72, 120, 300]) {
    const next = fit(
      { ...widths, version },
      fields,
      ["title"],
      900,
      (id) => id === "version",
      initial,
    );
    assert.equal(next.title, base.title);
    assert.equal(next.version, version);
  }
});

test("データ辞書の既定順は維持し、固定を外すと保存済みの列順へ戻る", () => {
  const ids = ["order", "name", "physical", "type"];
  const schema = new Map(ids.map((id) => [id, {}]));
  assert.deepEqual(order(schema, "", null, null), ids);
  const saved = "name,removed,order,order,physical";
  assert.deepEqual(order(schema, saved, null, "physical"), [
    "physical",
    "name",
    "order",
    "type",
  ]);
  assert.deepEqual(order(schema, saved, null, null), [
    "name",
    "order",
    "physical",
    "type",
  ]);
});

test("識別子が先頭の表では固定した名称を2列目に保つ", () => {
  const schema = new Map(["id", "path", "title"].map((id) => [id, {}]));
  assert.deepEqual(order(schema, "path,title,id", "id", "title"), [
    "id",
    "title",
    "path",
  ]);
});
