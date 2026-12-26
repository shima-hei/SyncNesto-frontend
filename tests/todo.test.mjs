import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

function load(path) {
  const source = ts.transpileModule(
    fs.readFileSync(new URL(path, import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText;
  const loaded = { exports: {} };
  new Function("module", "exports", "require", source)(
    loaded,
    loaded.exports,
    () => ({}),
  );
  return loaded.exports;
}

const {
  isSubmitEnter,
  parseTodoAssignee,
  parseTodoState,
  todoLinkTarget,
  todoProgress,
  todoUpdatePayload,
} = load("../features/todos/lib/todo.ts");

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

test("関連先はタスクとQ&Aだけをリンクにする", () => {
  assert.deepEqual(
    todoLinkTarget(5, {
      kind: "task",
      id: "9",
      container_id: null,
      relation_type: "promoted_task",
    }),
    { label: "タスク化：タスク", href: "/projects/joined/5/tasks/9" },
  );
  assert.deepEqual(
    todoLinkTarget(5, {
      kind: "qa_item",
      id: "2",
      container_id: null,
      relation_type: "from_qa",
    }),
    { label: "Q&Aから：Q&A", href: "/projects/joined/5/qa/2" },
  );
  assert.equal(
    todoLinkTarget(5, {
      kind: "document",
      id: "1",
      container_id: null,
      relation_type: "related",
    }),
    null,
  );
});
