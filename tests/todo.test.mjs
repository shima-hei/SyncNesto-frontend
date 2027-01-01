import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

function load(path, modules = {}) {
  const source = ts.transpileModule(
    fs.readFileSync(new URL(path, import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText;
  const loaded = { exports: {} };
  new Function("module", "exports", "require", source)(
    loaded,
    loaded.exports,
    (name) => modules[name] ?? {},
  );
  return loaded.exports;
}

const {
  isSubmitEnter,
  parseTodoAssignee,
  parseTodoState,
  todoHref,
  todoLinkTarget,
  todoProgress,
  todoUpdatePayload,
} = load("../features/todos/lib/todo.ts", {
  "@/lib/smart-links/reference": load("../lib/smart-links/reference.ts"),
});

test("IMEの変換確定やShift+Enterでは登録しない", () => {
  const enter = (nativeEvent, shiftKey = false) =>
    isSubmitEnter({ key: "Enter", shiftKey, nativeEvent });
  assert.equal(enter({ isComposing: false, keyCode: 13 }), true);
  assert.equal(enter({ isComposing: true, keyCode: 13 }), false);
  assert.equal(enter({ isComposing: false, keyCode: 229 }), false);
  assert.equal(enter({ isComposing: false, keyCode: 13 }, true), false);
  assert.equal(
    isSubmitEnter({ key: "a", nativeEvent: { isComposing: false } }),
    false,
  );
});

test("URLの絞り込みは既知の値だけを受け付ける", () => {
  assert.equal(parseTodoState("done"), "done");
  assert.equal(parseTodoState("__proto__"), "all");
  assert.equal(parseTodoAssignee("all"), "all");
  assert.equal(parseTodoAssignee("someone"), "me");
});

test("完了の割合は0件でも0%", () => {
  assert.equal(todoProgress(0, 0), 0);
  assert.equal(todoProgress(2, 1), 33);
  assert.equal(todoProgress(0, 4), 100);
});

test("行の編集は変更した項目だけを送り、空欄は解除として送る", () => {
  const todo = {
    title: "確認",
    due_date: "2026-12-24",
    note: "メモ",
    assignee: { id: 3, name: "a" },
  };
  assert.deepEqual(
    todoUpdatePayload(todo, {
      title: " 確認 ",
      dueDate: "2026-12-24",
      note: "メモ",
      assigneeId: 3,
    }),
    {},
  );
  assert.deepEqual(
    todoUpdatePayload(todo, {
      title: "再確認",
      dueDate: "",
      note: "  ",
      assigneeId: null,
    }),
    { title: "再確認", due_date: null, note: null, assignee_id: null },
  );
});

test("ToDoの位置を指定して一覧を開く", () => {
  assert.equal(todoHref(5, 12), "/projects/joined/5/todos?todo=12");
});

test("関連先は種別ごとの画面へのリンクにする", () => {
  const href = (kind, id, container_id = null, relation_type = "related") =>
    todoLinkTarget(5, { kind, id, container_id, relation_type });
  const base = "/projects/joined/5";
  assert.deepEqual(href("task", "9", null, "promoted_task"), {
    kind: "task",
    id: "9",
    relation: "タスク化",
    href: `${base}/tasks/9`,
  });
  assert.deepEqual(href("qa_item", "2", null, "from_qa"), {
    kind: "qa_item",
    id: "2",
    relation: "Q&Aから",
    href: `${base}/qa/2`,
  });
  assert.deepEqual(href("specification", "17"), {
    kind: "specification",
    id: "17",
    relation: null,
    href: `${base}/specifications/17`,
  });
  assert.equal(
    href("requirement", "3", 8).href,
    `${base}/requirements/8/items/3`,
  );
});

test("開けない関連先はリンクにしない", () => {
  const target = (kind) =>
    todoLinkTarget(5, {
      kind,
      id: "1",
      container_id: null,
      relation_type: "related",
    });
  for (const kind of ["requirement", "test_item", "test_case", "unknown"])
    assert.equal(target(kind), null);
});
