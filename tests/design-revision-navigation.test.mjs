import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { designDetailHref, designListHref, designRevisionSearch } =
  loadTypeScript(
    new URL(
      "../features/specifications/lib/design-navigation.ts",
      import.meta.url,
    ),
  );

const { screenListDetailHref } = loadTypeScript(
  new URL("../features/specifications/lib/specification.ts", import.meta.url),
);

test("構成ツリーから別の設計を開くときは元一覧の条件を保持し、版や指摘先を引き継がない", () => {
  for (const kind of ["screen", "api", "database"]) {
    const current = new URLSearchParams({
      kind,
      page: "3",
      group: "9",
      q: "名前 + 状態",
      version: "4",
      tab: "history",
      focus: "content/title",
    });
    const href =
      kind === "screen"
        ? screenListDetailHref(2, 15, "9", false, undefined, current)
        : designDetailHref(2, 15, "list", current);
    const [path, search] = href.split("?");
    assert.equal(path, "/projects/joined/2/specifications/15");
    assert.deepEqual(Object.fromEntries(new URLSearchParams(search)), {
      kind,
      from: "list",
      page: "3",
      group: "9",
      q: "名前 + 状態",
    });
  }
});

test("履歴で版を切り替えてもレビューの指摘先と元一覧の条件を保持する", () => {
  const old = new URLSearchParams({
    tab: "history",
    section: "responses",
    focus: "content/responses/5",
    from: "list",
    kind: "api",
    q: "名前 + 状態",
    version: "1",
  });
  const target = designRevisionSearch("?" + old, 2);
  const next = new URLSearchParams(target);
  assert.equal(next.get("version"), "2");
  assert.equal(designRevisionSearch(target, 2), undefined);
  next.set("version", "1");
  assert.deepEqual([...next], [...old]);
  for (const invalid of [-1, 0, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1])
    assert.equal(designRevisionSearch("?" + old, invalid), undefined);
  assert.equal(designRevisionSearch("?tab=review", 2), undefined);
});

test("共通レイアウトは画面一覧へ、単独詳細は元のビューへ戻る", () => {
  const params = new URLSearchParams(
    "view=layouts&from=layouts&group=5&version=1&tab=history",
  );
  const base = "/projects/joined/1/specifications?";
  assert.equal(
    designListHref(1, "screen", params, false),
    base + "kind=screen&view=list&group=5",
  );
  assert.equal(
    designListHref(1, "screen", params, true),
    base + "kind=screen&view=layouts&group=5",
  );
  assert.equal(
    designListHref(
      1,
      "api",
      new URLSearchParams("view=tree&set=2&api=40"),
      false,
    ),
    base + "kind=api&view=tree&set=2",
  );
});
