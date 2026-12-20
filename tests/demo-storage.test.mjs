import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

function load(path, dependencies = {}) {
  const result = { exports: {} };
  const source = ts.transpileModule(
    fs.readFileSync(new URL(path, import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText;
  new Function("require", "module", "exports", source)(
    (name) => dependencies[name] ?? {},
    result,
    result.exports,
  );
  return result.exports;
}

const demo = load("../lib/demo/session.ts");
test("サイドバーは同一IDの通常利用とデモを分離し、保存に失敗した設定を他の人へ引き継がない", () => {
  let user = { id: 3 };
  let temporary;
  const { useSidebarPreference } = load(
    "../features/app-shell/hooks/use-sidebar-preference.ts",
    {
      react: {
        useCallback: (fn) => fn,
        useSyncExternalStore: (_, snapshot) => snapshot(),
        useState: () => [
          temporary,
          (next) => {
            temporary = next;
          },
        ],
      },
      "@/lib/demo/session": demo,
      "@/features/auth/providers/auth-provider": { useAuth: () => ({ user }) },
    },
  );
  function storage() {
    const map = new Map();
    return {
      get length() {
        return map.size;
      },
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => map.set(key, value),
      key: (i) => Array.from(map.keys())[i],
      removeItem: (key) => map.delete(key),
    };
  }
  const local = storage();
  const session = storage();
  let disabled = false;
  global.window = {
    dispatchEvent() {},
    localStorage: local,
    get sessionStorage() {
      if (disabled) throw new Error("storage disabled");
      return session;
    },
  };
  try {
    assert.equal(useSidebarPreference().expanded, true);
    useSidebarPreference().toggleSidebar();
    assert.equal(local.getItem("syncnesto:sidebar:v1:3"), "collapsed");
    user = { id: 3, demo: { id: "one" } };
    demo.registerDemoUser(user);
    assert.equal(useSidebarPreference().expanded, true);
    disabled = true;
    useSidebarPreference().toggleSidebar();
    assert.equal(useSidebarPreference().expanded, false);
    user = { id: 4, demo: { id: "one" } };
    assert.equal(useSidebarPreference().expanded, true);
    user = { id: 3, demo: { id: "one" } };
    disabled = false;
    useSidebarPreference().toggleSidebar();
    assert.equal(temporary, undefined);
    assert.equal(
      session.getItem(demo.demoViewPrefix("one") + "sidebar:v1:3"),
      "expanded",
    );
    useSidebarPreference().toggleSidebar();
    assert.equal(useSidebarPreference().expanded, false);
    demo.clearDemoData(false);
    assert.equal(session.length, 0);
    assert.equal(local.length, 1);
    user = { id: 3 };
    assert.equal(useSidebarPreference().expanded, false);
  } finally {
    demo.clearDemoData(false);
    delete global.window;
  }
});

test("案件一覧は選択組織別、システム管理一覧は組織未所属でも利用者別に保存する", () => {
  let user = { id: 7 };
  let tenant = 1;
  const { useProjectViewKey } = load(
    "../hooks/use-project-view-preference.ts",
    {
      react: { useSyncExternalStore: (_, snapshot) => snapshot() },
      "@/lib/demo/session": demo,
      "@/features/auth/providers/auth-provider": { useAuth: () => ({ user }) },
      "@/lib/api/tenant-context": { getTenantSelectionSnapshot: () => tenant },
    },
  );
  const useProjectsKey = () => useProjectViewKey("organization", "joined");
  const useUsersKey = () => useProjectViewKey("system", "users");
  const first = useProjectsKey();
  const admin = useUsersKey();
  assert.ok(first.key && admin.key);
  assert.equal(first.previousKey, "");
  assert.equal(admin.previousKey, "");
  assert.notEqual(
    first.key,
    useProjectViewKey("organization", "management").key,
  );
  tenant = 2;
  assert.notEqual(first.key, useProjectsKey().key);
  tenant = null;
  assert.equal(useProjectsKey().key, "");
  assert.equal(useUsersKey().key, admin.key);
  user = { id: 8 };
  assert.notEqual(useUsersKey().key, admin.key);
  user = { id: 7, demo: { id: "one" } };
  assert.notEqual(useUsersKey().key, admin.key);
  assert.equal(useUsersKey().sessionOnly, true);
  user = null;
  assert.equal(useUsersKey().key, "");
});

test("表示設定は別組織・別デモと分離し、通常利用時だけ旧設定を引き継ぐ", () => {
  let user = { id: 1, demo: null };
  let tenant = 8;
  const { useProjectViewKey } = load(
    "../hooks/use-project-view-preference.ts",
    {
      react: { useSyncExternalStore: (_, snapshot) => snapshot() },
      "@/lib/demo/session": demo,
      "@/features/auth/providers/auth-provider": { useAuth: () => ({ user }) },
      "@/lib/api/tenant-context": { getTenantSelectionSnapshot: () => tenant },
    },
  );
  const saved = useProjectViewKey(3, "fields");
  const variants = ["inline-read", "read", "edit", "history"].map((variant) =>
    useProjectViewKey({ projectId: 3, variant }, "fields"),
  );
  assert.equal(new Set(variants.map((v) => v.key)).size, variants.length);
  for (const view of variants) {
    assert.equal(view.previousKey, saved.key);
    assert.notEqual(view.key, saved.key);
  }
  const fixed = { snapshot: "a".repeat(64) };
  const fixedKey = useProjectViewKey(fixed, "columns");
  assert.equal(fixedKey.previousKey, "");
  assert.equal(fixedKey.sessionOnly, true);
  assert.equal(useProjectViewKey({ snapshot: "無効" }, "columns").key, "");
  assert.notEqual(useProjectViewKey(fixed, "columns:order").key, fixedKey.key);
  assert.equal(saved.key, "syncnesto:project-view:v2:normal:1:8:3:fields");
  assert.equal(saved.previousKey, "syncnesto:screen-view:v1:1:3:fields");
  assert.equal(
    useProjectViewKey(3, "gantt-columns", false).key,
    "syncnesto:screen-view:v1:1:3:gantt-columns",
  );
  tenant = 9;
  const otherTenant = useProjectViewKey(3, "fields");
  assert.notEqual(otherTenant.key, saved.key);
  const otherEdit = useProjectViewKey(
    { projectId: 3, variant: "edit" },
    "fields",
  );
  assert.equal(otherEdit.previousKey, otherTenant.key);
  assert.notEqual(otherEdit.key, variants[2].key);
  user = { id: 1, demo: { id: "A" } };
  const first = useProjectViewKey(3, "fields");
  assert.equal(first.previousKey, "");
  assert.equal(first.sessionOnly, true);
  assert.equal(useProjectViewKey(3, "fields", false).key, first.key);
  user = { id: 1, demo: { id: "B" } };
  assert.notEqual(useProjectViewKey(3, "fields").key, first.key);
  tenant = null;
  assert.equal(useProjectViewKey(3, "fields").key, "");
  assert.equal(
    useProjectViewKey({ projectId: 3, variant: "edit" }, "fields").key,
    "",
  );
  user = null;
  assert.equal(useProjectViewKey(fixed, "columns").key, "");
});

test("デモを終了するとそのデモの一時表示設定だけを破棄する", () => {
  const keys = [
    demo.demoViewPrefix("A") + "list",
    demo.demoViewPrefix("AB") + "list",
    "normal",
    demo.demoViewPrefix("A") + "diagram",
  ];
  global.window = {
    sessionStorage: {
      get length() {
        return keys.length;
      },
      key: (i) => keys[i],
      removeItem: (name) => keys.splice(keys.indexOf(name), 1),
    },
  };
  try {
    demo.registerDemoStatus({ id: "A" });
    demo.clearDemoData(false);
    assert.deepEqual(keys, [demo.demoViewPrefix("AB") + "list", "normal"]);
  } finally {
    delete global.window;
    demo.clearDemoData(false);
  }
});
const form = load("../lib/draft/draft-storage.ts", {
  "@/lib/demo/session": demo,
  "./draft-key": {
    createDraftStorageKey: (id, scope) => `syncnesto:draft:user:${id}:${scope}`,
  },
});
const design = load("../features/test-designs/lib/draft.ts", {
  "@/lib/demo/session": demo,
});
const client = load("../lib/api/client.ts", {
  "@/lib/auth/shared-access-events": load(
    "../lib/auth/shared-access-events.ts",
  ),
  "@/lib/demo/session": demo,
  "./tenant-context": { getApiTenant: () => null },
});

test("更新には画面のrealmを添え、本人状態のGETでCookieの切り替えを再確認する", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (_url, options) => {
    calls.push(options.headers.get("X-Syncnesto-Data-Realm"));
    return options.method === "GET"
      ? Response.json({ id: 1, demo: null })
      : new Response(null, { status: 204 });
  };
  try {
    demo.registerDemoUser({
      id: 1,
      demo: {
        id: "before",
        expires_at: new Date(Date.now() + 60_000).toISOString(),
      },
    });
    await client.apiClient("/auth/me", { method: "PATCH", body: "{}" });
    await client.apiClient("/auth/me", { method: "GET" });
    await client.apiClient("/auth/me", { method: "PATCH", body: "{}" });
    assert.deepEqual(calls, ["demo", null, "normal"]);
  } finally {
    globalThis.fetch = originalFetch;
    demo.clearDemoData(false);
  }
});

test("デモ下書きは永続領域へ書かず、終了後の遅い書込も復活させない", async () => {
  const stored = new Map();
  const calls = [];
  global.window = {
    localStorage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => {
        calls.push(key);
        stored.set(key, value);
      },
      removeItem: (key) => stored.delete(key),
    },
  };
  global.indexedDB = {
    open: () => {
      throw new Error("Demo must not open IndexedDB");
    },
  };
  try {
    demo.registerDemoUser({
      id: 42,
      demo: {
        id: "a",
        expires_at: new Date(Date.now() + 60_000).toISOString(),
      },
    });
    form.writeStoredDraft(42, "task", { title: "一時入力" });
    assert.equal(form.readStoredDraft(42, "task").values.title, "一時入力");
    await design.writeDraft("demo:a:42:design", {
      design: { name: "一時設計" },
    });
    assert.equal(
      (await design.readDraft("demo:a:42:design")).design.name,
      "一時設計",
    );
    assert.deepEqual(calls, []);
    demo.clearDemoData(false);
    form.writeStoredDraft(42, "task", { title: "終了後に遅れて保存" });
    await design.writeDraft("demo:a:42:design", {
      design: { name: "遅れて保存" },
    });
    assert.equal(form.readStoredDraft(42, "task"), null);
    assert.equal(await design.readDraft("demo:a:42:design"), undefined);
    assert.deepEqual(calls, []);
    demo.registerDemoUser({ id: 100, demo: null });
    form.writeStoredDraft(100, "task", { title: "通常ユーザー" });
    assert.equal(
      form.readStoredDraft(100, "task").values.title,
      "通常ユーザー",
    );
    assert.equal(calls.length, 1);
  } finally {
    delete global.window;
    delete global.indexedDB;
    demo.clearDemoData(false);
  }
});

test("デモをリセットすると旧デモのメモリ下書きを復元しない", () => {
  demo.registerDemoUser({
    id: 43,
    demo: {
      id: "old",
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    },
  });
  demo.writeDemoDraft("field", { text: "old" });
  demo.registerDemoUser({
    id: 44,
    demo: {
      id: "new",
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    },
  });
  assert.equal(demo.readDemoDraft("field"), null);
  demo.clearDemoData(false);
});

test("statusで別デモへ切り替わった時点で旧フォームの保存を無効にする", () => {
  demo.registerDemoUser({
    id: 1,
    demo: {
      id: "old",
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    },
  });
  const previous = demo.getDraftSession(1);
  demo.registerDemoStatus({
    id: "new",
    expires_at: new Date(Date.now() + 60_000).toISOString(),
  });
  assert.equal(demo.isCurrentDraftSession(1, previous), false);
  assert.equal(demo.getDraftSession(1), null);
  demo.clearDemoData(false);
});

test("別DBで同じユーザーIDでも通常下書きを保持し、旧デモの遅い書込を拒否する", () => {
  const stored = new Map();
  global.window = {
    localStorage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
      removeItem: (key) => stored.delete(key),
    },
  };
  try {
    demo.registerDemoUser({ id: 1, demo: null });
    form.writeStoredDraft(1, "task", { title: "通常の下書き" });
    demo.registerDemoUser({
      id: 1,
      demo: {
        id: "isolated",
        expires_at: new Date(Date.now() + 60_000).toISOString(),
      },
    });
    const demoSession = demo.getDraftSession(1);
    assert.equal(form.readStoredDraft(1, "task"), null);
    form.writeStoredDraft(1, "task", { title: "デモの下書き" }, 1, demoSession);
    demo.clearDemoData(false);
    demo.registerDemoUser({ id: 1, demo: null });
    assert.equal(form.readStoredDraft(1, "task").values.title, "通常の下書き");
    form.writeStoredDraft(1, "task", { title: "遅れて書込" }, 1, demoSession);
    form.removeStoredDraft(1, "task", demoSession);
    assert.equal(form.readStoredDraft(1, "task").values.title, "通常の下書き");
    assert.equal(stored.size, 1);
  } finally {
    delete global.window;
    demo.clearDemoData(false);
  }
});
