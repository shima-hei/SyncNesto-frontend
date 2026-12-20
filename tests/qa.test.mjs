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

const { parseQaStatuses, qaStatusFilterLabel } = load(
  "../features/qa/lib/qa.ts",
);
const { qaCreatePayload, qaUpdatePayload } = load(
  "../features/qa/lib/qa-payload.ts",
);
const { notificationHref, notificationMessage } = load(
  "../features/notifications/lib/notification-display.ts",
);

const values = {
  title: " 件名 ",
  question: "",
  answerer: null,
  dueDate: "",
  categoryId: null,
  visibility: "customer",
  requirementDocumentId: 3,
  blocksApproval: true,
  impactScope: "",
};

test("URLの状態条件は未解決をまとめ、未知の値を捨てる", () => {
  assert.deepEqual(parseQaStatuses("open"), [
    "awaiting_answer",
    "awaiting_confirmation",
  ]);
  assert.deepEqual(parseQaStatuses("resolved,__proto__,x"), ["resolved"]);
  assert.deepEqual(parseQaStatuses(""), []);
  assert.equal(qaStatusFilterLabel("open"), "未解決");
});

test("権限のない項目は登録時に送らない（APIの403を避ける）", () => {
  const member = qaCreatePayload(values, {
    canEditQuestion: true,
    canManage: false,
    canLinkRequirement: false,
  });
  assert.equal(member.title, "件名");
  assert.equal("visibility" in member, false);
  assert.equal("requirement_document_id" in member, false);
  const admin = qaCreatePayload(values, {
    canEditQuestion: true,
    canManage: true,
    canLinkRequirement: true,
  });
  assert.equal(admin.visibility, "customer");
  assert.equal(admin.blocks_approval, true);
  assert.equal(admin.impact_scope, null);
});

test("更新は変更した項目と版だけを送る", () => {
  const permissions = {
    canEditQuestion: false,
    canManage: false,
    canLinkRequirement: true,
  };
  const body = qaUpdatePayload(
    values,
    { ...values, title: "変更", blocksApproval: false },
    7,
    permissions,
  );
  // 質問の項目を編集できない利用者の件名変更は送らない。
  assert.deepEqual(body, { version: 7, blocks_approval: false });
});

test("Q&Aの通知は詳細へ移動し、回答者の割り当てと分かる文言にする", () => {
  const base = {
    target_status: "available",
    project_id: 4,
    target_id: "9",
    context: { qa_item_id: 9 },
    snapshot: { actor_name: "佐藤", target_title: "仕様の確認" },
  };
  assert.equal(
    notificationHref({ ...base, target_type: "qa_item" }),
    "/projects/joined/4/qa/9",
  );
  assert.equal(
    notificationHref({ ...base, target_type: "qa_comment", target_id: "20" }),
    "/projects/joined/4/qa/9",
  );
  assert.match(
    notificationMessage({ ...base, type: "assigned", target_type: "qa_item" }),
    /回答者/,
  );
});
