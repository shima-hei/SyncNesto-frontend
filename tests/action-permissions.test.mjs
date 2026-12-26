import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import ts from "typescript";

const load = async (path) => {
  const { outputText } = ts.transpileModule(
    fs.readFileSync(new URL(path, import.meta.url), "utf8"),
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ES2022,
      },
    },
  );
  return import(
    `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
  );
};
const { getTaskCommentPermissions } = await load(
  "../features/tasks/lib/task-comment-permissions.ts",
);
const { getSelectableRequirementStatusOptions } = await load(
  "../features/requirements/constants/requirement-options.ts",
);

test("task comments can be edited by the author and deleted by the author or a project admin", () => {
  const base = { canComment: true, canModerate: false, userId: 1, authorId: 1 };
  const check = (input) => getTaskCommentPermissions({ ...base, ...input });

  assert.deepEqual(check({}), { canEdit: true, canDelete: true });
  assert.deepEqual(check({ authorId: 2 }), {
    canEdit: false,
    canDelete: false,
  });
  assert.deepEqual(check({ authorId: 2, canModerate: true }), {
    canEdit: false,
    canDelete: true,
  });
  assert.deepEqual(check({ canComment: false, canModerate: true }), {
    canEdit: false,
    canDelete: false,
  });
  // 投稿者とログイン情報がどちらも未取得でも、本人とは扱わない。
  assert.deepEqual(check({ userId: undefined, authorId: undefined }), {
    canEdit: false,
    canDelete: false,
  });
});

test("approved is selectable only with permission or when it is the saved status", () => {
  const has = (...args) =>
    getSelectableRequirementStatusOptions(...args).some(
      ({ value }) => value === "approved",
    );

  assert.equal(has(true, "draft"), true);
  assert.equal(has(false, "draft"), false);
  assert.equal(has(false, "approved"), true);
  assert.equal(getSelectableRequirementStatusOptions(false, "draft").length, 8);
});
