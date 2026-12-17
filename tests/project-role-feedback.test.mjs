import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { loadTypeScript } from "./load-typescript.mjs";

const { ApiError } = loadTypeScript(
  new URL("../lib/api/error.ts", import.meta.url),
);
const nodeRequire = createRequire(import.meta.url);

function load(file, dependencies) {
  const module = { exports: {} };
  const code = ts.transpileModule(
    readFileSync(new URL(file, import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  new Function("module", "exports", "require", code)(
    module,
    module.exports,
    (name) => dependencies[name] ?? nodeRequire(name),
  );
  return module.exports;
}

test("案件権限の再取得が拒否されたら、以前の管理者権限で判定しない", () => {
  const result = { data: { role: { key: "project_admin" } }, error: null };
  const { useCurrentProjectRole } = load(
    "../features/projects/hooks/use-current-project-role.ts",
    {
      "@/lib/api/error": { ApiError },
      "@/lib/api/generated/projects/projects": {
        useReadCurrentProjectRoleProjectsProjectIdMeGet: () => result,
      },
    },
  );
  assert.equal(useCurrentProjectRole(1).currentProjectRole, result.data);
  for (const status of [401, 403, 404]) {
    result.error = new ApiError({ status, message: "拒否" });
    const observed = useCurrentProjectRole(1);
    assert.equal(observed.currentProjectRole, null);
    assert.equal(observed.error, result.error);
  }
  result.data = { role: { key: "viewer" } };
  result.error = null;
  assert.equal(useCurrentProjectRole(1).currentProjectRole.role.key, "viewer");
});

test("閲覧専用に変わっても未保存と結果不明を区別する", () => {
  const feedback = load("../components/shared/forms/mutation-feedback.tsx", {
    "@/lib/api/error": { ApiError },
    "@/lib/utils": { cn: () => "" },
  });
  const { SaveStatus } = load("../components/shared/forms/save-status.tsx", {
    "./mutation-feedback": feedback,
  });
  const text = (props) =>
    renderToStaticMarkup(
      SaveStatus({ readOnly: true, version: 2, ...props }),
    ).replace(/<[^>]+>/g, "");
  assert.equal(text({}), "閲覧専用");
  assert.equal(text({ dirty: true }), "閲覧専用未保存");
  assert.equal(
    text({ dirty: true, unknown: "結果を照合中" }),
    "閲覧専用結果を照合中",
  );
  assert.equal(text({ readOnly: false }), "保存済み v2");
});
