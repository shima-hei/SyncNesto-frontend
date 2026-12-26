import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { designTargetHref } = loadTypeScript(
  new URL("../features/test-designs/lib/design-navigation.ts", import.meta.url),
);

test("パターン表は元のケースを保ち、使用項目のリンクは指定行だけを開く", () => {
  const route = "/projects/joined/5/test-designs/18";
  const table = designTargetHref(
    route +
      "?tab=cases&case=123&execution=456&table=old&item=other&from=overview",
    "table",
    "a",
  );
  assert.equal(
    table,
    route +
      "?tab=cases&case=123&execution=456&table=a&item=other&from=overview",
  );
  assert.equal(
    designTargetHref(table, "item", "new"),
    route + "?item=new&from=overview",
  );
});
test("パターン表の参照は名前を含めず、設計書の経路を保つ", () => {
  const relative = designTargetHref(
    "/projects/joined/5/test-designs/1?item=first",
    "table",
    "x&item=second",
  );
  const url = new URL(relative, "https://example.invalid");
  assert.equal(url.pathname, "/projects/joined/5/test-designs/1");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    item: "first",
    table: "x&item=second",
  });
});

test("通知から別の項目や表へ移った後は元のコメントを開き直さない", () => {
  for (const key of ["item", "table"]) {
    assert.equal(
      designTargetHref(
        "/projects/joined/1/test-designs/3?patternComment=2&from=overview",
        key,
        "id",
      ),
      "/projects/joined/1/test-designs/3?from=overview&" + key + "=id",
    );
  }
});
