import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "../../../tests/load-typescript.mjs";

const { defaultScreenColumns, layoutScreenColumns, readScreenColumnSettings } =
  loadTypeScript(new URL("./screen-list-columns.ts", import.meta.url));

const visible = defaultScreenColumns.order.filter(
  (id) => !defaultScreenColumns.hidden.includes(id),
);

test("列設定には表示中の実幅と非表示列の保存幅を表示する", () => {
  const { screenColumnOptions } = loadTypeScript(
    new URL(
      "../components/workspace/screen-column-settings.tsx",
      import.meta.url,
    ),
  );
  const settings = {
    ...defaultScreenColumns,
    widths: { updated_at: 208, groups: 184 },
  };
  for (const viewport of [1070, 1550]) {
    const { widths } = layoutScreenColumns(visible, settings.widths, viewport);
    const { columns } = screenColumnOptions(settings, settings.fixed, widths);
    for (const column of columns.filter((column) => column.visible))
      assert.equal(column.width, widths.get(column.id));
    assert.equal(columns.find((c) => c.id === "updated_at").width, 208);
    assert.equal(columns.find((c) => c.id === "field_count").width, 80);
    assert.equal(widths.get("groups"), 184);
  }
});

test("画面名とURLに余剰幅を配分する", () => {
  const layout = layoutScreenColumns(visible, {}, 1550);

  assert.equal(layout.width, 1550);
  assert.equal(layout.widths.get("title"), 256);
  assert.equal(layout.widths.get("route"), 218);
});

test("列幅変更では表示中の左側の列を伸縮させない", () => {
  for (const viewport of [1260, 1550, 2100]) {
    const base = layoutScreenColumns(visible, {}, viewport);
    for (const id of visible) {
      const next = layoutScreenColumns(
        visible,
        { [id]: base.widths.get(id) + 24 },
        viewport,
      );
      for (const left of visible.slice(0, visible.indexOf(id))) {
        assert.equal(next.widths.get(left), base.widths.get(left));
      }
    }
  }
});

test("画面名とURLの幅を手で変えても右端に隙間を残さない", () => {
  for (const viewport of [1550, 2100]) {
    for (const widths of [
      { title: 200 },
      { title: 200, route: 120 },
      { title: 200, route: 120, status: 100 },
      Object.fromEntries(visible.map((id) => [id, 90])),
    ]) {
      const layout = layoutScreenColumns(visible, widths, viewport);
      assert.equal(layout.width, viewport);
      for (const id of visible.slice(0, -1))
        if (id in widths) assert.equal(layout.widths.get(id), widths[id]);
    }
  }
});

test("幅が不足しても画面名と画面種別の幅を保つ", () => {
  const compact = layoutScreenColumns(visible, {}, 1070);
  const narrow = layoutScreenColumns(visible, {}, 620);

  assert.equal(compact.width, 1385);
  assert.equal(narrow.width, 1385);
  assert.equal(narrow.widths.get("title"), 230);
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
