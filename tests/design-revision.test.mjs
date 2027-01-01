import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const revision = loadTypeScript(
  new URL("../features/specifications/lib/design-revision.ts", import.meta.url),
);

const screen = (content = {}, values = {}) => ({
  title: "在庫一覧",
  summary: "",
  ...values,
  content: {
    type: "screen",
    fields: [
      { id: "f1", name: "店舗", required: false },
      { id: "f2", name: "在庫状態", choices: ["少ない", "欠品"] },
      { id: "f3", name: "入荷日" },
    ],
    actions: [
      {
        id: "e1",
        name: "検索",
        steps: [{ id: "s1", kind: "api", specification_id: 12 }],
      },
    ],
    ...content,
  },
});
const plain = (value) => JSON.parse(JSON.stringify(value));
const changes = (base, current) =>
  plain(revision.editChanges(base, current)).map(
    ({ section, item, kind, keys }) => [section, item, kind, keys],
  );

test("未入力と既定の空、確認用の管理情報は変更に数えない", () => {
  const current = screen({
    notes: "",
    annotations: [{ id: "a1" }],
    representative_preview: { kind: "html", target_id: "m1" },
  });
  current.content.fields[0] = {
    id: "f1",
    name: "店舗",
    required: null,
    choices: [],
  };
  assert.deepEqual(changes(screen(), current), []);
  const zero = screen();
  zero.content.fields[2].minimum = 0;
  assert.deepEqual(changes(screen(), zero), [
    ["fields", "f3", "changed", ["minimum"]],
  ]);
});

test("追加・変更・削除を項目ごとに見分け、1件ずつ元の並びへ戻せる", () => {
  const base = screen();
  const current = screen({ route: "/stocks" }, { title: "在庫の一覧" });
  current.content.fields = [
    { id: "f1", name: "店舗名" },
    { id: "f3", name: "入荷日" },
    { id: "f4", name: "" },
  ];
  assert.deepEqual(changes(base, current), [
    ["basic", "title", "changed", ["title"]],
    ["basic", "route", "changed", ["route"]],
    ["fields", "f1", "changed", ["name"]],
    ["fields", "f4", "added", []],
    ["fields", "f2", "removed", []],
  ]);
  const removed = revision.revertChange(base, current, {
    section: "fields",
    item: "f2",
  });
  assert.deepEqual(plain(removed.content.fields.map((item) => item.id)), [
    "f1",
    "f2",
    "f3",
    "f4",
  ]);
  let restored = current;
  for (const change of revision.editChanges(base, current))
    restored = revision.revertChange(base, restored, change);
  assert.deepEqual(changes(base, restored), []);
});

test("欄ごとの比較は、比べる相手に同じ項目があるときだけ出す", () => {
  const base = screen();
  const current = screen();
  current.content.fields[1].name = "状態";
  current.content.fields.push({ id: "f9", name: "新しい項目" });
  const path = "content/fields/f2/name";
  assert.deepEqual(plain(revision.changedValue(base, current, path)), {
    before: "在庫状態",
  });
  assert.equal(
    revision.changedValue(base, current, "content/fields/f9/name"),
    undefined,
  );
  assert.equal(
    revision.changedValue(base, current, "content/fields/f1/name"),
    undefined,
  );
  const restored = revision.restoreValue(base, current, path);
  assert.equal(restored.content.fields[1].name, "在庫状態");
  assert.equal(restored.content.fields[3].name, "新しい項目");
});

test("記載の編集で実物が変わったとみられる変更だけを確かめる", () => {
  const described = screen({}, { summary: "目的を補足" });
  described.content.fields[0].description = "誤字を直した説明";
  assert.deepEqual(plain(revision.wordingConcerns(screen(), described)), []);

  const renamed = screen();
  renamed.content.actions[0].name = "探す";
  renamed.content.actions[0].steps[0].specification_id = 34;
  renamed.content.fields.pop();
  const concerns = plain(revision.wordingConcerns(screen(), renamed));
  assert.equal(concerns.length, 3);
  assert.match(concerns.join("\n"), /「検索」から「探す」/);
  assert.match(concerns.join("\n"), /利用するAPI/);
  assert.match(concerns.join("\n"), /「入荷日」を削除/);
});

test("DBは物理名と型の変更を、論理名の直しと分ける", () => {
  const table = (column) => ({
    title: "在庫",
    summary: "",
    content: {
      type: "database",
      columns: [
        {
          id: "c1",
          name: "数量",
          physical_name: "quantity",
          data_type: "integer",
          ...column,
        },
      ],
    },
  });
  assert.deepEqual(
    plain(revision.wordingConcerns(table(), table({ name: "在庫数" }))),
    [],
  );
  assert.equal(
    revision.wordingConcerns(table(), table({ data_type: "bigint" })).length,
    1,
  );
});

test("変更点の値と場所を、IDではなく画面の言葉で示す", () => {
  const names = revision.referenceNames({
    fields: [{ id: "f1", name: "店舗" }],
    transitions: [{ id: "t1", name: "詳細へ", target_id: 7 }],
  });
  assert.equal(revision.formatValue("field_id", "f1", names), "店舗");
  assert.equal(revision.formatValue("target_id", 7, names), "SCR-0007");
  assert.equal(revision.formatValue("specification_id", 12, names), "API-0012");
  assert.equal(revision.formatValue("required", false, names), "いいえ");
  assert.equal(revision.formatValue("choices", ["a", "b"], names), "a、b");
  assert.equal(revision.formatValue("description", "", names), "なし");
  assert.equal(
    revision.changePathLabel("steps/t1/condition", names),
    "処理「詳細へ」の条件",
  );
});

test("見本は同じ状態どうしを、HTMLとワイヤーフレームをまとめて比べる", () => {
  const before = screen({
    mockups: [{ id: "m1", name: "基本", html: "<p>a</p>" }],
    artboards: [
      { id: "w1", name: "基本", components: [] },
      { id: "w2", name: "空", components: [] },
    ],
  });
  const after = screen({
    mockups: [{ id: "m2", name: "基本", html: "<p>b</p>" }],
    artboards: [
      { id: "w9", name: "基本", components: [] },
      { id: "w3", name: "読込中", components: [] },
    ],
  });
  const groups = plain(revision.sampleGroups(before, after));
  assert.deepEqual(
    groups.map((group) => [
      group.name,
      group.changed,
      Object.keys(group.pairs),
    ]),
    [
      ["基本", true, ["mockups", "artboards"]],
      ["読込中", true, ["artboards"]],
      ["空", true, ["artboards"]],
    ],
  );
  const [base] = revision.sampleGroups(before, after);
  assert.equal(revision.sameSample(base.pairs.mockups), false);
  assert.equal(revision.sameSample(base.pairs.artboards), true);
});

test("同じ名前の見本が複数あっても、取り違えずにすべて残す", () => {
  const boards = [
    { id: "w1", name: "基本", width: 1 },
    { id: "w2", name: "基本", width: 2 },
  ];
  const groups = revision.sampleGroups(
    screen({ artboards: boards }),
    screen({ artboards: [...boards].reverse() }),
  );
  assert.equal(groups.length, 2);
  assert.ok(groups.every((group) => !group.changed));
});

test("並び順だけの変更も1件と数え、追加した項目を動かさずに戻す", () => {
  const current = screen();
  const [first, second, third] = current.content.fields;
  current.content.fields = [third, { id: "f9", name: "追加" }, first, second];
  const found = revision.editChanges(screen(), current);
  assert.deepEqual(
    plain(found).map(({ item, kind }) => [item, kind]),
    [
      ["f9", "added"],
      ["@order", "changed"],
    ],
  );
  const restored = revision.revertChange(screen(), current, found[1]);
  assert.deepEqual(plain(restored.content.fields.map((item) => item.id)), [
    "f1",
    "f9",
    "f2",
    "f3",
  ]);
});

test("同じ状態のHTMLとワイヤーフレームは、1件にまとめて数える", () => {
  const sample = (text) =>
    screen({
      mockups: [{ id: "m1", name: "基本", html: text }],
      artboards: [{ id: "w1", name: "基本", width: text.length }],
    });
  const changed = revision.editChanges(sample("a"), sample("bb"));
  assert.equal(changed.length, 2);
  assert.equal(revision.groupChanges(changed).length, 1);
});

test("APIの定義は、パラメータと応答ごとに数えて1件ずつ戻せる", () => {
  const api = (operation) => ({
    title: "検索",
    summary: "",
    content: { type: "api", method: "GET", path: "/stocks", operation },
  });
  const store = { name: "store", in: "query", schema: { type: "integer" } };
  const base = api({
    parameters: [store, { name: "page", in: "query" }],
    responses: { 200: { description: "一覧" } },
  });
  const current = api({
    parameters: [
      { ...store, schema: { type: "string" }, "x-syncnesto-id": "x" },
      { name: "empty", in: "query" },
    ],
    responses: { 200: { description: "一覧" }, 404: { description: "なし" } },
  });
  const found = revision.editChanges(base, current);
  assert.deepEqual(
    plain(found).map(({ item, name, kind }) => [item, name, kind]),
    [
      ["parameters/query:store", "store", "changed"],
      ["parameters/query:empty", "empty", "added"],
      ["responses/404", "404", "added"],
      ["parameters/query:page", "page", "removed"],
    ],
  );
  const restored = found.reduce(
    (values, change) => revision.revertChange(base, values, change),
    current,
  );
  assert.deepEqual(plain(revision.editChanges(base, restored)), []);
});
