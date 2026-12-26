import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { sharedOrigin } = loadTypeScript(
  new URL("../lib/navigation/shared-origin.ts", import.meta.url),
);
const { withListReturn } = loadTypeScript(
  new URL("../lib/navigation/list-return.ts", import.meta.url),
);
const id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const publication = "/shared/publications/" + id;
const project = "/shared/projects/" + id;

test("共有資料と判断依頼の復帰先はその画面の条件だけを引き継ぐ", () => {
  const query = new URLSearchParams({
    q: "版 & +",
    kind: "requirement_document",
    cursor: "x".repeat(1000),
  });
  const listing = project + "?tab=publications&" + query;
  assert.equal(sharedOrigin(listing + "&unrelated=value#anchor").href, listing);
  assert.equal(
    sharedOrigin(project + "?tab=decisions&q=test&review=responded&fixed=all")
      .href,
    project + "?tab=decisions&review=responded&fixed=all",
  );
  assert.equal(
    sharedOrigin("/shared/comments?commentPage=2&formalPage=5").href,
    "/shared/comments?commentPage=2",
  );
  const target = withListReturn(publication + "?formal=pending", listing);
  assert.equal(sharedOrigin(target, id).href, target);
  assert.equal(
    sharedOrigin(withListReturn(publication, target), id).href,
    publication,
  );
});

test("外部、業務画面、別資料、不明なタブの復帰先を許可しない", () => {
  for (const value of [
    null,
    "//other.example/shared/comments",
    "/projects/joined/5",
    "/shared/account",
    project,
    project + "?tab=other",
    "/shared/projects/not-an-id?tab=comments",
    publication + "/../other",
    publication.replace("aaaaaaaa", "bbbbbbbb"),
  ])
    assert.equal(sharedOrigin(value, id), undefined);
  assert.equal(sharedOrigin(publication), undefined);
  assert.equal(
    sharedOrigin(withListReturn(publication, "/other"), id).href,
    publication,
  );
});
