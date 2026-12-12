import assert from "node:assert/strict";
import test from "node:test";
import { guestActivityHref } from "./guest-activity-href.ts";

test("共有通知では公開版に紐づくレビューと正式承認を区別する", () => {
  const item = { publication_id: "p", id: "n", thread_id: "other" };
  for (const [kind, path] of [
    ["requirement_review_requested", "requirement-reviews"],
    ["requirement_approval_requested", "requirement-approvals"],
  ])
    assert.equal(
      guestActivityHref({ ...item, kind }),
      `/shared/publications/p/${path}/n`,
    );
});

test("共有資料とスレッドのリンクはゲスト用の経路内で組み立てる", () => {
  const item = { publication_id: "p", kind: "publication_shared" };
  assert.equal(guestActivityHref(item), "/shared/publications/p");
  assert.equal(
    guestActivityHref({
      ...item,
      kind: "shared_comment_reply",
      thread_id: "t#1&other",
    }),
    "/shared/publications/p?thread=t%231%26other#shared-comments",
  );
});
