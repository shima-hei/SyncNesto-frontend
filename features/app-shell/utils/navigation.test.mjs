import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const cache = new Map();
function load(path) {
  if (cache.has(path)) return cache.get(path);
  const loadedModule = { exports: {} };
  cache.set(path, loadedModule.exports);
  const code = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const require = (specifier) => {
    if (specifier === "lucide-react")
      return Object.fromEntries(
        [
          "HomeIcon",
          "SearchIcon",
          "FolderKanbanIcon",
          "SettingsIcon",
          "UsersIcon",
          "CircleHelpIcon",
        ].map((icon) => [icon, () => null]),
      );
    const target = specifier.startsWith("@/")
      ? resolve(root, specifier.slice(2))
      : resolve(dirname(path), specifier);
    return load(`${target}.ts`);
  };
  vm.runInNewContext(code, {
    module: loadedModule,
    exports: loadedModule.exports,
    require,
  });
  return loadedModule.exports;
}

const { mainNavigation, managementNavigation } = load(
  resolve(root, "features/app-shell/constants/navigation.ts"),
);
const { getVisibleNavigationItems, isNavigationItemActive } = load(
  resolve(root, "features/app-shell/utils/navigation.ts"),
);
const { getBreadcrumbItems, breadcrumbResourceLabel } = load(
  resolve(root, "features/app-shell/utils/breadcrumbs.ts"),
);

test("daily navigation is direct and keeps existing routes", () => {
  assert.equal(
    mainNavigation.map((item) => `${item.title}:${item.href}`).join(","),
    "ホーム:/,案件:/projects/joined,自分の作業:/#my-work,検索:/search",
  );
  assert.equal(
    mainNavigation.some((item) => item.children?.length),
    false,
  );
  const projects = mainNavigation.find(
    (item) => item.href === "/projects/joined",
  );
  assert.equal(
    isNavigationItemActive(projects, "/projects/joined/7/tasks/12"),
    true,
  );
  assert.equal(isNavigationItemActive(projects, "/projects/management"), false);
});

test("project roles do not expose system management navigation", () => {
  for (const key of ["member", "manager", "project_admin", "viewer"]) {
    assert.equal(
      getVisibleNavigationItems(managementNavigation, {
        system_roles: [{ key }],
      }).length,
      0,
    );
  }
  assert.equal(getVisibleNavigationItems(managementNavigation, null).length, 0);
});

test("system admin sees system management destinations", () => {
  const items = getVisibleNavigationItems(managementNavigation, {
    system_roles: [{ key: "system_admin" }],
  });
  assert.equal(
    items.map((item) => `${item.title}:${item.href}`).join(","),
    "管理ホーム:/system,全体の組織管理:/system/tenants,全体のユーザー管理:/system/users",
  );
});

test("breadcrumbs use daily and management labels without duplicate project hierarchy", () => {
  assert.equal(
    getBreadcrumbItems("/projects/joined")
      .map((item) => item.label)
      .join(","),
    "プロジェクト",
  );
  const detail = getBreadcrumbItems("/projects/joined/7/tasks/12");
  assert.equal(detail[0].href, "/projects/joined");
  assert.equal(detail[1].dynamicId, 7);
  assert.equal(
    getBreadcrumbItems("/projects/management")
      .map((item) => item.label)
      .join(","),
    "現在の組織,プロジェクト管理",
  );
  assert.equal(
    getBreadcrumbItems("/system/users")
      .map((item) => item.label)
      .join(","),
    "システム管理,全体のユーザー管理",
  );
});

test("詳細のパンくずは内部IDを表示せず、名称を取得する対象を保持する", () => {
  for (const [path, label, type, id] of [
    ["tasks/51", "タスク詳細", "task", 51],
    ["requirements/11", "要件定義書詳細", "requirement-document", 11],
    ["requirements/11/items/21", "要件詳細", "requirement", 21],
    ["specifications/31", "設計書詳細", "specification", 31],
    ["test-designs/41", "テスト設計書詳細", "test-design", 41],
    ["documents/61", "ドキュメント詳細", "document", 61],
  ]) {
    const items = getBreadcrumbItems(`/projects/joined/7/${path}`);
    assert.equal(items.at(-1).label, label);
    assert.equal(items.at(-1).href, undefined);
    assert.equal(items.at(-1).dynamicType, type);
    assert.equal(items.at(-1).dynamicId, id);
    assert.equal(items[1].dynamicId, 7);
  }
  const review = getBreadcrumbItems(
    "/projects/joined/7/requirement-workflow/19f781b1-b76d-4042-a9cd-ffc1d4c1122c",
  );
  assert.equal(review.length, 3);
  assert.equal(review.at(-1).label, "レビュー");
  assert.equal(review.at(-1).href, undefined);
});

test("system and organization homes remain separate for a dual-role user", () => {
  const { getAuthenticatedHome, isSystemPath } = load(
    resolve(root, "features/app-shell/utils/scope.ts"),
  );
  assert.equal(
    getAuthenticatedHome({ system_roles: [{ key: "system_admin" }] }),
    "/system",
  );
  assert.equal(getAuthenticatedHome({ system_roles: [] }), "/");
  assert.equal(isSystemPath("/"), false);
  assert.equal(isSystemPath("/organization"), false);
  assert.equal(isSystemPath("/system"), true);
  assert.equal(isSystemPath("/system/tenants/42"), true);
  assert.equal(isSystemPath("/systematic"), false);
  assert.equal(
    isNavigationItemActive({ href: "/system" }, "/system/tenants"),
    false,
  );
  const items = getBreadcrumbItems("/system/tenants/42");
  assert.equal(items[0].href, "/system");
  assert.equal(items[2].label, "組織詳細");
});

test("パンくずは案件、対象ID、要件の親文書が合うときだけ名称を使う", () => {
  const entry = (path) =>
    getBreadcrumbItems("/projects/joined/7/" + path).at(-1);
  for (const path of [
    "tasks/20",
    "test-designs/20",
    "requirements/20",
    "documents/20",
    "specifications/20",
  ]) {
    const item = entry(path);
    const data = { id: 20, project_id: 7, name: "表示名" };
    assert.equal(breadcrumbResourceLabel(item, data, 7), data.name);
    assert.equal(
      breadcrumbResourceLabel(item, { ...data, id: 21 }, 7),
      undefined,
    );
    assert.equal(breadcrumbResourceLabel(item, data, 6), undefined);
    assert.equal(
      breadcrumbResourceLabel(item, { ...data, project_id: undefined }, 7),
      undefined,
    );
  }
  const item = entry("requirements/30/items/10");
  const requirement = { id: 10, document_id: 30, title: "対象の要件" };
  assert.equal(
    breadcrumbResourceLabel(item, { requirement }, 7, 30),
    requirement.title,
  );
  assert.equal(
    breadcrumbResourceLabel(item, { requirement }, 7, 31),
    undefined,
  );
  assert.equal(
    breadcrumbResourceLabel(
      item,
      { requirement: { ...requirement, id: 11 } },
      7,
      30,
    ),
    undefined,
  );
  const workflowId = "decision";
  const request = {
    id: workflowId,
    project_id: 7,
    kind: "formal_approval",
    title: "本文の名称",
  };
  assert.equal(breadcrumbResourceLabel({ workflowId }, request, 7), "正式承認");
  assert.equal(
    breadcrumbResourceLabel({ workflowId }, { ...request, kind: "review" }, 7),
    "レビュー",
  );
  assert.equal(breadcrumbResourceLabel({ workflowId }, request, 8), undefined);
});
