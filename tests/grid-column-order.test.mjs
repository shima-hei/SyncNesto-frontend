import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { orderedGridColumnIds: order } = loadTypeScript(
  new URL("../lib/tables/grid-column-order.ts", import.meta.url),
);
const { fitGridColumnWidths: fit } = loadTypeScript(
  new URL("../lib/tables/grid-column-width.ts", import.meta.url),
);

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
  assert.equal(
    fit(widths, fields, fill, 858, (id) => id === "path", initial),
    widths,
  );
  assert.equal(
    fit(widths, fields, fill, 320, () => false, initial),
    widths,
  );
  assert.equal(fit(widths, fields, fill, 2500, () => false, initial).path, 640);
  const moved = ["id", "path", "title"];
  for (const title of [176, 360]) {
    assert.equal(
      fit(
        { ...widths, title },
        moved,
        fill,
        858,
        (id) => id === "title",
        initial,
      ).path,
      501,
    );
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
