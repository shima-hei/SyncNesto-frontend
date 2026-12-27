import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { replaceEqualDeep } from "@tanstack/react-query";

const directory = path.dirname(fileURLToPath(import.meta.url));

// 既存のTypeScriptコンパイラで純粋関数だけを読み込み、ブラウザ依存を持ち込まない。
const cache = new Map();
function load(file) {
  file = path.resolve(directory, "..", file);
  if (cache.has(file)) return cache.get(file);
  const source = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const loaded = { exports: {} };
  const requireLocal = (name) =>
    name === "@tanstack/react-query"
      ? { replaceEqualDeep }
      : load(path.resolve(path.dirname(file), name + ".ts"));
  new Function("require", "module", "exports", source)(
    requireLocal,
    loaded,
    loaded.exports,
  );
  cache.set(file, loaded.exports);
  return loaded.exports;
}
const clipboard = load("features/test-designs/lib/clipboard.ts");
const tabularText = load("lib/tables/tabular-text.ts");
const { planTaskBatch } = load("features/tasks/lib/task-batch-import.ts");
const domain = load("features/test-designs/lib/design.ts");
const { activityTargets, readCommentActivity } = load(
  "features/test-designs/lib/comment-activity.ts",
);

test("投稿だけのコメントを除き、履歴は50件ずつ要求し、変更がなければ通信しない", async () => {
  const calls = [];
  const read = async (ids) => {
    calls.push(ids);
    return ids.map((comment_id) => ({
      comment_id,
      current_comment_version: 2,
    }));
  };
  assert.deepEqual(
    await readCommentActivity(activityTargets([{ id: 1, version: 1 }]), read),
    [],
  );
  const comments = Array.from({ length: 52 }, (_, i) => ({
    id: i + 1,
    version: i === 0 ? 1 : 2,
  }));
  const rows = await readCommentActivity(activityTargets(comments), read);
  assert.deepEqual(
    calls.map((batch) => batch.length),
    [50, 1],
  );
  assert.deepEqual(
    rows.map((row) => row.comment_id),
    comments.slice(1).map((row) => row.id),
  );
});

test("コメントの版や対象が違う履歴を表示中の投稿と混ぜない", async () => {
  const targets = [{ id: 2, version: 4 }];
  for (const [comment_id, current_comment_version] of [
    [2, 5],
    [3, 4],
  ]) {
    assert.equal(
      await readCommentActivity(targets, async () => [
        { comment_id, current_comment_version },
      ]),
      null,
    );
  }
});

const { compareDesignEdits } = load(
  "features/test-designs/lib/design-conflict.ts",
);

test("設計の競合を同じセルで比較し、下書きにない開始値を推定しない", () => {
  const base = {
    id: 8,
    project_id: 2,
    version: 5,
    name: "登録",
    description: "",
    pattern_tables: [{ id: "t", name: "ログイン" }],
    patterns: [{ id: "p", table_id: "t", code: "P001" }],
    items: [{ id: "i", code: "T001", content: "旧手順" }],
    columns: [],
    links: [],
    factors: [],
    levels: [],
    values: [],
    expected_values: [{ id: "e", name: "閲覧可能", table_id: "t" }],
    expected_selections: [{ id: "a", pattern_id: "p", expected_value_id: "e" }],
    layout: {},
  };
  const input = { ...base, name: "編集", expected_selections: [] };
  const latest = {
    ...base,
    version: 6,
    description: "注記",
    items: [{ ...base.items[0], content: "新手順" }],
    expected_selections: [{ ...base.expected_selections[0], id: "b" }],
  };
  const result = compareDesignEdits(base, input, latest, true);
  assert.equal(result.beforeVersion, 5);
  assert.equal(result.latestVersion, 6);
  assert.equal(result.fields.length, 4);
  const selection = result.fields.find((r) => r.label.includes("閲覧可能"));
  assert.match(selection.label, /ログイン.*P001/);
  assert.deepEqual(
    [selection.before, selection.input, selection.latest],
    ["選択あり", "選択なし", "選択あり"],
  );
  const item = result.fields.find((r) => r.label.includes("T001"));
  assert.match(item.latest, /新手順/);
  assert.equal(item.input, item.before);
  const missing = compareDesignEdits(base, input, latest, false);
  assert(
    missing.fields.length > 0 &&
      missing.fields.every((r) => r.before === "記録なし"),
  );
});
const { expectedSelectionPatch, mergeExpectedSelections, getDesignSaveResult } =
  load("features/test-designs/lib/save-result.ts");

test("期待値の選択だけを差分保存し、複合変更・別版は全体保存に残す", () => {
  const row = { id: "a", position: 0, pattern_id: "p", expected_value_id: "e" };
  const saved = {
    id: 1,
    project_id: 2,
    version: 4,
    name: "テスト",
    items: [{ id: "item", code: "T001" }],
    layout: { widths: { code: 110 } },
    values: [{ id: "v", level_id: "l" }],
    expected_selections: [row],
  };
  const design = structuredClone(saved);
  design.expected_selections = [
    { id: "b", pattern_id: "p", expected_value_id: "f" },
  ];
  assert.deepEqual(expectedSelectionPatch(saved, design), {
    version: 4,
    add: design.expected_selections,
    remove_ids: ["a"],
  });
  assert.equal(expectedSelectionPatch(saved, structuredClone(saved)), null);
  for (const other of [
    { name: "別" },
    { project_id: 3 },
    { id: 3 },
    { version: 3 },
    { items: [{ id: "item", code: "T002" }] },
    { layout: { widths: { code: 111 } } },
    { values: [{ id: "v", level_id: null }] },
    { expected_selections: [{ ...row, position: 1 }] },
  ])
    assert.equal(expectedSelectionPatch(saved, { ...design, ...other }), null);
  const result = {
    id: 1,
    project_id: 2,
    version: 5,
    updated_at: "2026-12-20T08:00:00Z",
    expected_selections: [{ ...design.expected_selections[0], position: 0 }],
  };
  const actual = mergeExpectedSelections(saved, design, result);
  assert.deepEqual(actual, { ...saved, ...result });
  assert.equal(actual.values, saved.values);
  assert.equal(saved.version, 4);
  for (const mismatch of [
    { id: 7 },
    { project_id: 1 },
    { version: 6 },
    { expected_selections: [] },
  ])
    assert.throws(() =>
      mergeExpectedSelections(saved, design, { ...result, ...mismatch }),
    );
  const attempt = { design, baseVersion: 4 };
  assert.equal(getDesignSaveResult(attempt, actual), "saved");
  assert.equal(getDesignSaveResult(attempt, saved), "unchanged");
  assert.equal(
    getDesignSaveResult(attempt, { ...actual, expected_selections: [] }),
    "conflict",
  );
});
const { executionStatus, caseStatusByKey } = load(
  "features/test-designs/lib/case-status.ts",
);
const { frozenColumnCount, projectSelection } = load(
  "features/test-designs/lib/grid-view.ts",
);

test("固定版の列の設定は番号だけを保存し、描画と操作には元のIDを使う", async () => {
  const { snapshotColumnSlots, snapshotColumnKey } = load(
    "features/test-designs/lib/snapshot-columns.ts",
  );
  const keys = ["code", "担当者,備考", "パターンID"];
  const slots = snapshotColumnSlots(keys);
  assert.deepEqual(keys.map(slots.slot), ["c0", "c1", "c2"]);
  const calls = [];
  const view = slots.restore({
    columns: [{ id: "c0" }, { id: "c2" }, { id: "c1" }],
    visible: ["c0", "c2"],
    widths: { c0: 90, c2: 211, c1: 104 },
    moveColumn: (...args) => calls.push(args),
    onVisibility: (...args) => calls.push(args),
    onWidth: (...args) => calls.push(args),
  });
  assert.deepEqual(view.visible, ["code", "パターンID"]);
  assert.deepEqual(
    view.columns.map((c) => c.id),
    ["code", "パターンID", "担当者,備考"],
  );
  assert.equal(view.widths["パターンID"], 211);
  view.moveColumn(keys[2], keys[1]);
  view.onVisibility(keys[1], true);
  view.onWidth(keys[2], 241);
  assert.deepEqual(calls, [
    ["c2", "c1"],
    ["c1", true],
    ["c2", 241],
  ]);
  const identity = [
    "user",
    "tenant",
    "project",
    "view",
    "node",
    "revision",
    "items",
  ];
  const digest = await snapshotColumnKey(JSON.stringify(identity));
  assert.match(digest, /^[0-9a-f]{64}$/);
  for (const value of identity) {
    assert.notEqual(
      digest,
      await snapshotColumnKey(
        JSON.stringify(identity.map((x) => (x === value ? x + "2" : x))),
      ),
    );
  }
});

test("実行履歴はケースと同じ状態を使い、未知の過去の値も維持する", () => {
  const { TestCaseReadStatus } = load(
    "lib/api/generated/model/testCaseReadStatus.ts",
  );
  for (const key of Object.values(TestCaseReadStatus)) {
    assert.equal(executionStatus(key), caseStatusByKey[key]);
    assert.equal(executionStatus(key).key, key);
  }
  assert.equal(executionStatus("failed").tone, "danger");
  assert.equal(executionStatus("blocked").label, "保留");
  assert.deepEqual(executionStatus("旧結果"), {
    tone: "neutral",
    label: "旧結果",
  });
});

test("テスト表は行番号と操作できる領域を残して固定し、幅が戻ると復帰する", () => {
  assert.equal(frozenColumnCount(464, [140, 180], 2), 2);
  assert.equal(frozenColumnCount(463, [140, 180], 2), 1);
  assert.equal(frozenColumnCount(464, [140, 180], 2, undefined, 96), 1);
  assert.equal(frozenColumnCount(390, [640, 180], 2), 0);
  assert.equal(frozenColumnCount(900, [640, 180], 1), 1);
});

test("指摘先の水準・組み合わせ列が収まる幅で固定列を復帰する", () => {
  const level = { index: 1, width: 180 };
  const pattern = { index: 5, width: 120 };
  const count = (viewport, target) =>
    frozenColumnCount(viewport, [140, 180], 2, target);
  assert.equal(count(337, level), 0);
  assert.equal(count(368, level), 1);
  assert.equal(count(464, level), 2);
  assert.equal(count(370, pattern), 1);
  assert.equal(count(487, pattern), 1);
  assert.equal(count(488, pattern), 2);
});

test("表示列を移動したときは同じ列を追い、非表示なら識別列に戻る", () => {
  const before = ["code", "content", "expected"];
  const point = { row: 9, col: 1 };
  assert.deepEqual(
    projectSelection(before, ["code", "expected", "content"], point),
    { row: 9, col: 2 },
  );
  assert.deepEqual(projectSelection(before, ["code", "expected"], point), {
    row: 9,
    col: 0,
  });
});
const sheets = load("features/test-designs/lib/sheets.ts");
const matrix = load("features/test-designs/lib/matrix.ts");
const tables = load("features/test-designs/lib/pattern-tables.ts");
const caseDiff = load("features/test-designs/lib/case-diff.ts");
const { textHeight, gridTextHeight } = load(
  "features/test-designs/lib/row-height.ts",
);

test("一覧と専用編集で利用者・組織・案件・設計書・デモの下書きを分離する", () => {
  const row = { project_id: 7, id: 23 };
  const key = (id = 3, tenant = 5, design = row, demo = null) =>
    domain.designDraftKey({ id, demo }, tenant, design);
  assert.equal(key(), "3:tenant:5:7:23");
  assert.equal(key(3, 5, row, { id: 1 }), "demo:1:3:tenant:5:7:23");
  assert.equal(
    new Set([
      key(),
      key(4),
      key(3, 6),
      key(3, 5, { ...row, id: 24 }),
      key(3, 5, { ...row, project_id: 8 }),
      key(3, 5, row, { id: 1 }),
      key(3, 5, row, { id: 2 }),
    ]).size,
    7,
  );
});

test("名称保存でも取得した項目順・組合せ・期待値・書式をそのまま送り編集開始時の版を使う", () => {
  const content = {
    name: "当初",
    version: 9,
    items: [{ code: "T010" }, { code: "T002" }],
    values: [{ id: "v" }],
    expected_selections: [{ id: "e" }],
    layout: { widths: { content: 300 } },
  };
  const row = { ...content, id: 2, project_id: 3, updated_at: "now" };
  const request = domain.designSaveBody({ ...row, name: "改名" }, 8);
  assert.deepEqual(request, { ...content, name: "改名", version: 8 });
  assert.equal(row.name, "当初");
  assert.equal(row.version, 9);
});

test("設計変更は既存の差分処理で変更フィールドだけを表示する", () => {
  const before = {
    item: {
      code: "T001",
      content: "ログインできること",
      steps: "ログインボタンを押す",
      expected_result: "トップ画面が表示される",
      custom_values: { priority: "高" },
    },
    pattern_table: { id: "table-1", name: "ログインパターン" },
    pattern: { code: "P001" },
    values: [
      { factor_id: "factor-1", factor: "ユーザー種別", level: "管理者" },
    ],
    expected_values: [{ id: "expected-1", name: "成功" }],
    columns: { priority: "優先度" },
  };
  const after = structuredClone(before);
  after.item.steps = "必要項目を入力し、ログインボタンを押す";
  after.item.expected_result = "ダッシュボードが表示される";
  after.pattern_table.name = "認証パターン";
  after.pattern.description = "境界値";
  after.values[0].level = "一般ユーザー";
  after.expected_values[0].name = "ログイン成功";
  after.expected_values.push({ id: "expected-2", name: "監査ログを記録" });
  const rows = caseDiff.getCaseDesignDiff(before, after);
  assert.deepEqual(
    rows.map((row) => row.label),
    [
      "操作・実行手順",
      "期待結果",
      "パターン表",
      "組み合わせ",
      "ユーザー種別",
      "パターンの期待値",
    ],
  );
  assert.equal(rows[0].oldValue, "ログインボタンを押す");
  assert.equal(rows[0].newValue, "必要項目を入力し、ログインボタンを押す");
  assert.equal(rows.at(-1).newValue, "ログイン成功\n監査ログを記録");
  assert.deepEqual(caseDiff.getCaseDesignDiff(before, before), []);
});

test("同名の水準・期待値への差し替えも差分として示す", () => {
  const before = {
    item: { code: "T001", content: "ログイン" },
    pattern_table: { id: "table-1", name: "ログインパターン" },
    pattern: { id: "pattern-1", code: "P001" },
    values: [
      {
        factor_id: "factor-1",
        factor: "ユーザー種別",
        level_id: "level-1",
        level: "管理者",
      },
    ],
    expected_value: { id: "expected-1", name: "成功" },
  };
  const after = structuredClone(before);
  after.pattern_table.id = "table-2";
  after.pattern.id = "pattern-2";
  after.values[0].level_id = "level-2";
  after.expected_value.id = "expected-2";
  const rows = caseDiff.getCaseDesignDiff(before, after);
  assert.deepEqual(
    rows.map((row) => row.label),
    [
      "パターン表の参照先",
      "組み合わせの参照先",
      "ユーザー種別の水準の参照先",
      "パターンの期待値の参照先",
    ],
  );
  assert.equal(rows[2].oldValue, "以前の「管理者」");
  assert.equal(rows[2].newValue, "別の「管理者」に変更");
});

test("実施順の列を保持しケース数列を表示しない。改行と折り返しで行高を広げる", () => {
  assert.deepEqual(
    sheets
      .gridData(empty(), "items")
      .columns.slice(0, 9)
      .map((c) => c.key),
    [
      "code",
      "target_feature",
      "viewpoint",
      "content",
      "preconditions",
      "steps",
      "test_data",
      "expected_result",
      "pattern_table_id",
    ],
  );
  assert.ok(
    !sheets
      .gridData(empty(), "items")
      .columns.some((c) => c.key === "case_count"),
  );
  assert.equal(textHeight("a\nb\nc", 180), 72);
  assert.ok(textHeight("長い日本語の操作手順を記入します", 80) > 36);
});

test("項目の表示と編集は3行以上も折り返し、長大な値では行高だけを制限する", () => {
  const long = "操作手順と結果".repeat(1000);
  assert.equal(gridTextHeight("items", "短文", 280), 36);
  assert.equal(gridTextHeight("items", "確認\n変更\n保存\n再取得", 280), 92);
  assert.equal(gridTextHeight("items", long, 280), 300);
  assert.equal(gridTextHeight("items", "短文", 280, 2), 72);
  assert.equal(gridTextHeight("items", "入力画面", 180, 2), 72);
  assert.equal(gridTextHeight("items", long, 280, 2), 300);
  assert.equal(gridTextHeight("matrix", long, 280), textHeight(long, 280));
});

test("明示的な区切り行を保存対象として挿入し、ケース数から除外する", () => {
  const design = empty();
  sheets.editCells(
    design,
    "items",
    [{ row: 0, key: "content", value: "先頭" }],
    1,
  );
  sheets.editCells(
    design,
    "items",
    [{ row: 1, key: "content", value: "末尾" }],
    2,
  );
  domain.insertItem(design, design.items[1].id, true);
  assert.equal(design.items.length, 3);
  assert.equal(design.items[1].is_spacer, true);
  assert.equal(sheets.gridData(design, "items").rows[1].spacer, true);
  assert.equal(
    [...tables.caseCounts(design).values()].reduce((a, b) => a + b, 0),
    2,
  );
  sheets.editCells(
    design,
    "items",
    [{ row: 1, key: "content", value: "新しい項目" }],
    3,
  );
  assert.equal(design.items[1].is_spacer, false);
  assert.match(design.items[1].code, /^T\d{3}$/);
});

test("途中への挿入・削除後は区切り行を除いて項目IDを行順に振り直す", () => {
  const design = empty();
  sheets.editCells(
    design,
    "items",
    [0, 1, 2].map((row) => ({ row, key: "content", value: `項目${row}` })),
    3,
  );
  const stableIds = design.items.map((item) => item.id);
  domain.insertItem(design, stableIds[1], false);
  assert.deepEqual(
    design.items.map((item) => item.code),
    ["T001", "T002", "T003", "T004"],
  );
  assert.deepEqual(
    [design.items[0].id, design.items[2].id, design.items[3].id],
    stableIds,
  );
  const insertedId = design.items[1].id;
  domain.insertItem(design, stableIds[2], true);
  assert.equal(design.items[3].is_spacer, true);
  assert.deepEqual(
    design.items.filter((item) => !item.is_spacer).map((item) => item.code),
    ["T001", "T002", "T003", "T004"],
  );
  sheets.deleteRows(design, "items", [insertedId]);
  assert.deepEqual(
    design.items.filter((item) => !item.is_spacer).map((item) => item.code),
    ["T001", "T002", "T003"],
  );
  assert.deepEqual(
    design.items.map((item) => item.position),
    [0, 1, 2, 3],
  );
});

test("保存済みの旧い飛び番は読込時に整え、元データを変更しない", () => {
  const design = empty();
  design.items = ["T001", "T004", "T002"].map((code, position) => ({
    id: `item-${position}`,
    code,
    position,
    custom_values: {},
  }));
  const ordered = domain.withOrderedItemCodes(design);
  assert.deepEqual(
    ordered.items.map((item) => item.code),
    ["T001", "T002", "T003"],
  );
  assert.deepEqual(
    design.items.map((item) => item.code),
    ["T001", "T004", "T002"],
  );
  assert.equal(domain.withOrderedItemCodes(ordered), ordered);
});
function empty() {
  return {
    id: 1,
    project_id: 1,
    name: "設計",
    version: 1,
    items: [],
    factors: [],
    levels: [],
    patterns: [],
    values: [],
    links: [],
    columns: [],
    layout: {},
  };
}

test("複数期待値の貼り付け・個別解除・複製を保持する", () => {
  const d = empty();
  d.patterns = [{ id: "p", code: "P001" }];
  d.expected_values = [
    { id: "a", name: "成功" },
    { id: "b", name: "記録" },
  ];
  matrix.editMatrix(d, [
    { row: 4, key: "p", value: "●" },
    { row: 5, key: "p", value: "○" },
  ]);
  assert.equal(d.expected_selections.length, 2);
  assert.equal(matrix.matrixRows(d)[5].values.p, "●");
  assert.deepEqual(matrix.matrixBodyRows(d), matrix.matrixRows(d).slice(4));
  const copy = matrix.duplicatePattern(d, "p");
  assert.equal(d.patterns.find((p) => p.id === copy).code, "P002");
  assert.equal(
    d.expected_selections.filter((v) => v.pattern_id === copy).length,
    2,
  );
  matrix.editMatrix(d, [{ row: 4, key: "p", value: "" }]);
  assert.deepEqual(
    d.expected_selections
      .filter((v) => v.pattern_id === "p")
      .map((v) => v.expected_value_id),
    ["b"],
  );
});

test("末尾の空入力を保存せず貼り付け中の空行も除外する", () => {
  const d = empty();
  sheets.editCells(d, "items", [{ row: 0, key: "content", value: "" }], 1);
  assert.equal(d.items.length, 0);
  sheets.editCells(
    d,
    "items",
    [
      { row: 0, key: "content", value: "一件目" },
      { row: 1, key: "content", value: "" },
      { row: 2, key: "content", value: "二件目" },
    ],
    3,
  );
  assert.deepEqual(
    d.items.map((i) => i.content),
    ["一件目", "二件目"],
  );
});

test("マトリクスの排他選択・期待値・複製を独立データとして保持する", () => {
  const d = empty();
  d.factors = [{ id: "f", name: "因子" }];
  d.levels = [
    { id: "a", factor_id: "f", name: "A" },
    { id: "b", factor_id: "f", name: "B" },
  ];
  d.patterns = [{ id: "p", code: "P001" }];
  d.expected_values = [{ id: "e", name: "成功" }];
  matrix.editMatrix(d, [
    { row: 4, key: "p", value: "○" },
    { row: 5, key: "p", value: "○" },
    { row: 6, key: "p", value: "○" },
  ]);
  assert.equal(d.values.length, 1);
  assert.equal(d.values[0].level_id, "b");
  assert.equal(d.expected_selections[0].expected_value_id, "e");
  const copy = matrix.duplicatePattern(d, "p");
  assert.equal(
    d.expected_selections.find((v) => v.pattern_id === copy).expected_value_id,
    "e",
  );
  assert.equal(d.links.length, 0);
  matrix.removeMatrixRows(d, ["b", "expected:e"]);
  assert.ok(d.values.every((v) => v.level_id === null));
  assert.equal(d.expected_selections.length, 0);
});

test("ID列が空の貼り付けでも新規項目は自動採番する", () => {
  const d = empty();
  sheets.editCells(
    d,
    "items",
    [
      { row: 0, key: "code", value: "" },
      { row: 0, key: "content", value: "確認" },
    ],
    1,
  );
  assert.equal(d.items[0].code, "T001");
});

test("1万水準と1万パターンでも空の交点を生成しない", () => {
  const d = empty();
  d.factors = [{ id: "f", name: "因子" }];
  d.levels = Array.from({ length: 10000 }, (_, i) => ({
    id: `l${i}`,
    factor_id: "f",
    name: `水準${i}`,
  }));
  d.patterns = Array.from({ length: 10000 }, (_, i) => ({
    id: `p${i}`,
    code: `P${i}`,
  }));
  d.values = d.patterns.map((p, i) => ({
    id: `v${i}`,
    pattern_id: p.id,
    factor_id: "f",
    level_id: `l${i}`,
  }));
  const rows = matrix.matrixRows(d);
  assert.equal(rows.length, 10004);
  assert.ok(rows.reduce((n, r) => n + Object.keys(r.values).length, 0) < 80000);
});

test("用途別の表を分離し、表なしは1ケースとして計算する", () => {
  const d = empty();
  sheets.editCells(
    d,
    "items",
    [
      { row: 0, key: "content", value: "ログイン" },
      { row: 1, key: "content", value: "タイトル" },
    ],
    2,
  );
  const a = tables.createPatternTable(d, d.items[0].id);
  const b = tables.createPatternTable(d);
  tables.editPatternTable(d, a, (v) => {
    sheets.addRow(v, "factors");
    sheets.addRow(v, "patterns");
    sheets.addRow(v, "patterns");
  });
  tables.editPatternTable(d, b, (v) => {
    sheets.addRow(v, "factors");
    sheets.addRow(v, "patterns");
  });
  assert.equal(tables.tableDesign(d, a).patterns.length, 2);
  assert.equal(tables.tableDesign(d, b).patterns.length, 1);
  assert.equal(tables.caseCount(d, d.items[0].id), 2);
  assert.equal(tables.caseCount(d, d.items[1].id), 1);
  tables.deletePatternTable(d, a);
  assert.equal(tables.caseCount(d, d.items[0].id), 1);
  assert.equal(d.patterns.length, 1);
  assert.equal(d.patterns[0].table_id, b);
});

test("TSVは改行・タブ・引用符・末尾の空セルを往復できる", () => {
  const values = [
    ["改行\nあり", "タブ\tあり", '"引用"', ""],
    ["", "日本語", "x", ""],
  ];
  assert.deepEqual(
    clipboard.parseTsv(
      clipboard.toTsv(values.map((r) => r.map((value) => ({ value })))),
    ),
    values,
  );
  assert.deepEqual(clipboard.parseTsv("a\tb\r\nc\td\r\n"), [
    ["a", "b"],
    ["c", "d"],
  ]);
});

test("書式付きHTMLでセル本文をHTMLとして実行しない", () => {
  const html = clipboard.toHtml([
    [
      {
        value: '<script>alert("x")</script>',
        style: { bold: true, background: "#ffffff" },
      },
    ],
  ]);
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("font-weight:bold"));
  assert.ok(html.includes("&lt;script&gt;"));
});

test("全組み合わせの生成は既存の無効パターンも重複追加しない", () => {
  const d = empty();
  d.factors = [
    { id: "f1", name: "ユーザー" },
    { id: "f2", name: "状態" },
  ];
  d.levels = [
    { id: "a", factor_id: "f1", name: "管理者" },
    { id: "b", factor_id: "f1", name: "一般" },
    { id: "c", factor_id: "f2", name: "あり" },
    { id: "d", factor_id: "f2", name: "なし" },
  ];
  domain.generatePatterns(d);
  assert.equal(d.patterns.length, 4);
  assert.equal(d.values.length, 8);
  d.patterns[0].enabled = false;
  domain.generatePatterns(d);
  assert.equal(d.patterns.length, 4);
  assert.equal(d.patterns[0].enabled, false);
});

test("一括貼り付けは行を追加し、書式を安定IDに紐づける", () => {
  const d = empty();
  sheets.editCells(
    d,
    "items",
    [
      { row: 0, key: "content", value: "ログイン", style: { bold: true } },
      { row: 1, key: "content", value: "ログアウト" },
    ],
    2,
  );
  assert.equal(d.items.length, 2);
  assert.equal(d.items[1].content, "ログアウト");
  assert.equal(d.layout.cells[`items:${d.items[0].id}:content`].bold, true);
  sheets.deleteRows(d, "items", [d.items[1].id]);
  assert.equal(d.layout.cells[`items:${d.items[0].id}:content`].bold, true);
});

test("別因子の水準を拒否し、水準削除時は対象外へ切り替える", () => {
  const d = empty();
  d.factors = [
    { id: "f1", name: "A" },
    { id: "f2", name: "B" },
  ];
  d.levels = [{ id: "l", factor_id: "f2", name: "B水準" }];
  d.patterns = [{ id: "p", code: "P001" }];
  assert.throws(() =>
    sheets.editCells(d, "patterns", [{ row: 0, key: "f1", value: "B水準" }], 1),
  );
  sheets.editCells(d, "patterns", [{ row: 0, key: "f2", value: "B水準" }], 1);
  sheets.deleteRows(d, "levels", ["l"]);
  assert.equal(d.values[0].level_id, null);
});

test("多対多のリンクは元項目・パターン削除時に整理する", () => {
  const d = empty();
  sheets.addRow(d, "items");
  sheets.addRow(d, "items");
  sheets.addRow(d, "patterns");
  sheets.addRow(d, "patterns");
  for (let i = 0; i < 4; i++) sheets.addRow(d, "links");
  assert.equal(d.links.length, 4);
  sheets.deleteRows(d, "patterns", [d.patterns[0].id]);
  assert.equal(d.links.length, 2);
  sheets.deleteRows(d, "items", [d.items[0].id]);
  assert.equal(d.links.length, 1);
});

test("10,000行を一括追加して一意なIDとコードを保持する", () => {
  const d = empty();
  const edits = Array.from({ length: 10000 }, (_, row) => ({
    row,
    key: "content",
    value: `項目${row + 1}`,
  }));
  sheets.editCells(d, "items", edits, 10000);
  assert.equal(d.items.length, 10000);
  assert.equal(new Set(d.items.map((i) => i.id)).size, 10000);
  assert.equal(new Set(d.items.map((i) => i.code)).size, 10000);
  assert.equal(d.items[9999].content, "項目10000");
});

test("別表の組み合わせや因子値も保存上限に含め、超過時はどちらの表も変更しない", () => {
  for (const [field, limit, error] of [
    ["patterns", 10_000, /設計書全体.*10,000/],
    ["values", 100_000, /設計書全体.*100,000/],
  ]) {
    const d = empty();
    const a = tables.createPatternTable(d);
    const b = tables.createPatternTable(d);
    d.patterns.push({ id: "other", table_id: b });
    const existing =
      field === "values" ? { pattern_id: "other" } : { table_id: b };
    d[field] = Array.from({ length: limit - 1 }, (_, i) => ({
      ...existing,
      id: field === "patterns" && !i ? "other" : String(i),
    }));
    const add = (v) => {
      if (field === "values" && !v.patterns.length)
        v.patterns.push({ id: "here" });
      v[field].push({ id: "new-" + v[field].length, pattern_id: "here" });
    };
    tables.editPatternTable(d, a, add);
    assert.equal(d[field].length, limit);
    const snapshot = JSON.stringify(d);
    assert.throws(() => tables.editPatternTable(d, a, add), error);
    assert.equal(JSON.stringify(d), snapshot);
    tables.editPatternTable(d, a, (v) => v[field].pop());
    assert.equal(d[field].length, limit - 1);
  }
});
test("生成上限まで登録済みでも再生成は重複しない", () => {
  const d = empty();
  d.factors = [{ id: "f", name: "因子" }];
  d.levels = Array.from({ length: 10000 }, (_, i) => ({
    id: `l${i}`,
    factor_id: "f",
    name: `水準${i}`,
  }));
  domain.generatePatterns(d);
  domain.generatePatterns(d);
  assert.equal(d.patterns.length, 10000);
  assert.equal(d.values.length, 10000);
});
test("タスクの一括登録はCSVの引用・改行、行番号、行数制限を維持する", () => {
  const input =
    '\uFEFFタスク名,説明\r\n"タスク, A","一行目\r\n二行目"\r\nタスクB,';
  assert.deepEqual(planTaskBatch(input, ",").tasks, [
    { line: 2, title: "タスク, A", description: "一行目\r\n二行目" },
    { line: 4, title: "タスクB", description: "" },
  ]);
  assert.throws(
    () => planTaskBatch("タスク名\n" + "追加\n".repeat(21), "\t"),
    /20行/,
  );
  assert.throws(
    () => planTaskBatch("タスク名\nタスク\t追加情報", "\t"),
    /2行目/,
  );
});

test("見出し順を解決し、同じ名前・説明だけを物理行番号で重複として識別する", () => {
  const input =
    '説明,タスク名\n"改行\nあり", 確認 \n"改行\nあり",確認\n別,確認';
  assert.deepEqual(planTaskBatch(input, ","), {
    headers: ["説明", "タスク名"],
    tasks: [
      { line: 2, title: "確認", description: "改行\nあり" },
      { line: 4, title: "確認", description: "改行\nあり", duplicateOf: 2 },
      { line: 6, title: "確認", description: "別" },
    ],
  });
  assert.throws(() => planTaskBatch("タスク名,タスク名\nA,B", ","), /1行目/);
  assert.throws(() => planTaskBatch("説明,タスク名\nA", ","), /2行目/);
});

test("一覧のTSVは式風の文字列をテキストにし、負数の工数は数値のまま扱う", () => {
  const serialized = tabularText.toSpreadsheetTsv([
    ["値", "工数"],
    ["  ＝TEST", -5],
    ["一行目\t二行目", 0],
  ]);
  assert.deepEqual(clipboard.parseTsv(serialized), [
    ["値", "工数"],
    ["'  ＝TEST", "-5"],
    ["一行目\t二行目", "0"],
  ]);
});
