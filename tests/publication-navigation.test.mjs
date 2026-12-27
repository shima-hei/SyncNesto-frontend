import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { publicationSearch } = loadTypeScript(
  new URL(
    "../features/artifact-publications/lib/requirement-publication-navigation.ts",
    import.meta.url,
  ),
);

test("公開対象を切り替えた時だけ三つの子一覧のページを解除する", () => {
  const params = new URLSearchParams({
    release: "r1",
    page: "4",
    publication: "p1",
    recipientPage: "2",
    grantPage: "3",
    eventPage: "5",
    eventSort: "time:desc",
  });
  const search = "?" + params;
  assert.deepEqual(publicationSearch(search, "p1"), params);
  for (const id of ["p2", ""]) {
    assert.deepEqual(Object.fromEntries(publicationSearch(search, id)), {
      release: "r1",
      page: "4",
      ...(id ? { publication: id } : {}),
      eventSort: "time:desc",
    });
  }
});
