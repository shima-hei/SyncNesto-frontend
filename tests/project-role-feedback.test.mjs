import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient } from "@tanstack/react-query";
import ts from "typescript";
import { loadTypeScript } from "./load-typescript.mjs";

const { ApiError } = loadTypeScript(
  new URL("../lib/api/error.ts", import.meta.url),
);
const nodeRequire = createRequire(import.meta.url);

function load(file, dependencies) {
  const loaded = { exports: {} };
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
    loaded,
    loaded.exports,
    (name) => dependencies[name] ?? nodeRequire(name),
  );
  return loaded.exports;
}

test("案件権限の再取得が拒否されたら、以前の管理者権限で判定しない", () => {
  const result = { data: { role: { key: "project_admin" } }, error: null };
  const { useCurrentProjectRole: readStubbedRole } = load(
    "../features/projects/hooks/use-current-project-role.ts",
    {
      "@/lib/api/error": { ApiError },
      "@tanstack/react-query": { useQuery: () => result },
      "@/lib/api/generated/projects/projects": {
        getReadCurrentProjectRoleProjectsProjectIdMeGetQueryKey: (id) => [id],
      },
    },
  );
  assert.equal(readStubbedRole(1).currentProjectRole, result.data);
  for (const status of [401, 403, 404]) {
    result.error = new ApiError({ status, message: "拒否" });
    const observed = readStubbedRole(1);
    assert.equal(observed.currentProjectRole, null);
    assert.equal(observed.error, result.error);
  }
  result.data = { role: { key: "viewer" } };
  result.error = null;
  assert.equal(readStubbedRole(1).currentProjectRole.role.key, "viewer");
});

test("案件ロールの拒否後は再取得に成功するまで拒否前の値を使わない", async (t) => {
  const client = new QueryClient();
  const other = new QueryClient();
  t.after(() => {
    client.clear();
    other.clear();
  });
  const key = (id) => [`/projects/${id}/me`];
  const admin = { role: { key: "project_admin" } };
  const viewer = { role: { key: "viewer" } };
  let next = admin;
  let query;
  const { useCurrentProjectRole: read } = load(
    "../features/projects/hooks/use-current-project-role.ts",
    {
      "@/lib/api/error": { ApiError },
      "@tanstack/react-query": {
        useQuery: (options) => {
          query = options;
          return client.getQueryState(options.queryKey) ?? {};
        },
      },
      "@/lib/api/generated/projects/projects": {
        getReadCurrentProjectRoleProjectsProjectIdMeGetQueryKey: key,
        readCurrentProjectRoleProjectsProjectIdMeGet: async (
          id,
          { signal },
        ) => {
          assert.equal(id, 1);
          assert.equal(signal.aborted, false);
          if (next instanceof Error) throw next;
          return next;
        },
      },
    },
  );
  client.setQueryData(key(2), admin);
  other.setQueryData(key(1), admin);
  read(1);
  for (const status of [401, 403, 404]) {
    next = admin;
    await client.fetchQuery(query);
    const fail = async (code) => {
      next = new ApiError({ status: code, message: "照会失敗" });
      await assert.rejects(client.fetchQuery(query), (error) => error === next);
      assert.equal(read(1).error, next);
    };
    await fail(500);
    assert.deepEqual(read(1).currentProjectRole, admin);
    await fail(status);
    assert.equal(client.getQueryData(key(1)), null);
    await fail(500);
    assert.equal(read(1).currentProjectRole, null);
    assert.equal(client.getQueryData(key(2)), admin);
    assert.equal(other.getQueryData(key(1)), admin);
    next = viewer;
    await client.fetchQuery(query);
    assert.deepEqual(read(1).currentProjectRole, viewer);
  }
});

test("共有と固定版は親の拒否を優先し、親が照会しないときだけ案件ロールを取得する", () => {
  const user = { user_type: "internal", demo: false };
  const requests = [];
  const { useArtifactActionVisibility: visible } = load(
    "../features/projects/hooks/use-artifact-action-visibility.ts",
    {
      "@/features/auth/providers/auth-provider": { useAuth: () => ({ user }) },
      "./use-current-project-role": {
        useCurrentProjectRole: (id, enabled) => {
          if (enabled) requests.push(id);
          return { currentProjectRole: { role: { key: "project_admin" } } };
        },
      },
    },
  );
  assert.equal(visible(1, null), false);
  assert.equal(visible(1, "member"), false);
  assert.equal(visible(1, "manager"), true);
  assert.deepEqual(requests, []);
  assert.equal(visible(2), true);
  assert.deepEqual(requests, [2]);
  user.demo = true;
  assert.equal(visible(1, "project_admin"), false);
  user.demo = false;
  user.user_type = "guest";
  assert.equal(visible(1, "project_admin"), false);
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
