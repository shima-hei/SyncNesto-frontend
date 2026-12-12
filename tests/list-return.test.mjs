import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { safeListReturn, withListReturn, viewDetailHref } = loadTypeScript(
  new URL("../lib/navigation/list-return.ts", import.meta.url),
);

test("同じ画面の詳細は指定した対象だけを置き換え、元の複数条件も別タブの宛先も変えない", () => {
  const filters = new URLSearchParams(
    "page=2&kind=a&kind=b&release=old&release=older",
  );
  const id = "version&kind=c#fragment";
  const href = viewDetailHref(filters, "release", id);
  const target = new URL(href, "https://example.invalid/releases");
  assert.equal(target.pathname, "/releases");
  assert.equal(target.searchParams.get("page"), "2");
  assert.deepEqual(target.searchParams.getAll("kind"), ["a", "b"]);
  assert.deepEqual(target.searchParams.getAll("release"), [id]);
  assert.deepEqual(filters.getAll("release"), ["old", "older"]);
  assert.equal(
    viewDetailHref(
      new URLSearchParams("planningView=phases"),
      "phaseDetail",
      42,
    ),
    "?planningView=phases&phaseDetail=42",
  );
});

test("タスク詳細から見積の条件へ戻り、別案件や外部の復帰先を許可しない", () => {
  const base = "/projects/joined/7/planning";
  const path = base + "?planningView=estimate&effortSearch=A%26B&page=3";
  const task = new URL(
    withListReturn("/projects/joined/7/tasks/5", path),
    "https://example.invalid",
  );
  assert.equal(safeListReturn(task.searchParams.get("returnTo"), base), path);
  for (const bad of [
    path.replace("/7/", "/8/"),
    "https://example.invalid" + path,
  ]) {
    assert.equal(safeListReturn(bad, base), base);
  }
});

test("見積の条件変更で元のページだけを解除し他ビューの指定を保持する", () => {
  const { writeEffortFilter, initialEffortFilter } = loadTypeScript(
    new URL("../features/tasks/lib/effort-workspace.ts", import.meta.url),
  );
  const params = new URLSearchParams(
    "planningView=estimate&estimatePage=7&phaseDetail=3",
  );
  writeEffortFilter(params, { ...initialEffortFilter, search: "次の日程" });
  assert.equal(params.has("estimatePage"), false);
  assert.equal(params.get("phaseDetail"), "3");
  assert.equal(params.get("effortSearch"), "次の日程");
});
