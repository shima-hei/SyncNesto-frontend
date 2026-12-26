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

const { guestActivityHref } = load(
  "../features/guest-workspace/lib/guest-activity-href.ts",
);

const base = {
  id: "8d5f1c9e-2f0b-4a54-9e0b-3c1d2a4b5c6d",
  title: "QA-2 帳票の締め日",
  thread_id: null,
  created_at: "2026-12-20T00:00:00Z",
  expires_at: "2026-12-27T00:00:00Z",
  read_at: null,
};

test("Q&Aの通知は参加世代のQ&A詳細を開く", () => {
  assert.equal(
    guestActivityHref({
      ...base,
      kind: "qa_answered",
      publication_id: null,
      participation_id: "11111111-2222-4333-8444-555555555555",
      qa_item_id: 7,
    }),
    "/shared/projects/11111111-2222-4333-8444-555555555555/qa/7",
  );
});

test("共有資料の通知はこれまでどおり資料を開く", () => {
  assert.equal(
    guestActivityHref({
      ...base,
      kind: "publication_shared",
      publication_id: "99999999-8888-4777-8666-555555555555",
    }),
    "/shared/publications/99999999-8888-4777-8666-555555555555",
  );
});
