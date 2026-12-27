import assert from "node:assert/strict";
import test from "node:test";

import {
  notificationDateGroup,
  notificationHref,
  notificationMessage,
} from "../../../lib/notifications/notification-display.ts";
import { formatRelativeDate } from "../../../lib/format/date.ts";

const item = {
  id: 1,
  type: "assigned",
  project_id: 7,
  target_type: "task",
  target_id: "8",
  target_status: "available",
  context: {},
  snapshot: {
    actor_name: "山田",
    project_name: "案件",
    target_title: "ログイン",
  },
};

test("fixed approval notices lead to the canonical decision and distinguish exceptions", () => {
  const fixed = {
    ...item,
    type: "fixed_approval_decided",
    target_type: "fixed_approval",
    context: { approval_id: "a-b-c", action: "approved_with_exceptions" },
  };
  assert.equal(
    notificationHref(fixed),
    "/projects/joined/7/fixed-approvals/a-b-c",
  );
  assert.match(notificationMessage(fixed), /例外あり正式承認/);
  assert.match(
    notificationMessage({
      ...fixed,
      context: { ...fixed.context, action: "rejected" },
    }),
    /差し戻し/,
  );
  assert.equal(
    notificationHref({ ...fixed, target_status: "forbidden" }),
    null,
  );
  assert.equal(notificationHref({ ...fixed, context: {} }), null);
});

test("proxy approval notices tell the reviewer and open the approved revision", () => {
  const notice = {
    ...item,
    type: "design_proxy_approved",
    target_type: "specification",
    context: { subject_type: "revision", subject_id: "4" },
  };
  assert.equal(
    notificationMessage(notice),
    "山田さんが「ログイン」の承認をあなたの代理で記録しました",
  );
  assert.equal(
    notificationHref(notice),
    "/projects/joined/7/specifications/8?tab=history&version=4",
  );
});

test("shared comment notices open the fixed discussion and require both scoped identifiers", () => {
  const notice = {
    ...item,
    type: "shared_comment_replied",
    target_type: "shared_publication_comment",
    context: { publication_id: "version", thread_id: "thread" },
  };
  assert.match(notificationMessage(notice), /共有コメントに返信/);
  assert.equal(
    notificationHref(notice),
    "/projects/joined/7/artifact-publications?publication=version&view=discussion&thread=thread#shared-comments",
  );
  assert.equal(
    notificationHref({ ...notice, context: { thread_id: "thread" } }),
    null,
  );
  assert.equal(
    notificationHref({ ...notice, target_status: "forbidden" }),
    null,
  );
});

test("matrix notifications link to the scoped comment without copying its content or field", () => {
  const notice = {
    ...item,
    type: "mentioned",
    target_type: "test_design_comment",
    target_id: "92",
    context: { design_id: 5, subject_id: "a&table=other" },
  };
  const base = "/projects/joined/7/test-designs/5";
  for (const subject_type of [
    "factor",
    "factor_level",
    "combination",
    "expected_value",
  ]) {
    const n = { ...notice, context: { ...notice.context, subject_type } };
    assert.equal(notificationHref(n), base + "?patternComment=92");
    assert.equal(notificationHref({ ...n, target_id: "92&item=1" }), base);
    assert.equal(notificationHref({ ...n, target_status: "forbidden" }), null);
  }
  assert.equal(
    notificationHref({
      ...notice,
      context: { design_id: 5, subject_type: "design" },
    }),
    base,
  );
});

test("target information maps to existing task, requirement, issue and comment routes", () => {
  assert.equal(notificationHref(item), "/projects/joined/7/tasks/8");
  assert.equal(
    notificationHref({
      ...item,
      target_type: "requirement",
      context: { document_id: 9 },
    }),
    "/projects/joined/7/requirements/9/items/8",
  );
  assert.equal(
    notificationHref({
      ...item,
      target_type: "open_issue",
      context: { document_id: 9 },
    }),
    "/projects/joined/7/requirements/9?tab=issues",
  );
  assert.equal(
    notificationHref({
      ...item,
      target_type: "task_comment",
      context: { task_id: 10 },
    }),
    "/projects/joined/7/tasks/10",
  );
  for (const target_type of [
    "requirement_comment",
    "requirement_target_comment",
  ]) {
    assert.equal(
      notificationHref({
        ...item,
        target_type,
        context: { document_id: 9, requirement_id: 12 },
      }),
      "/projects/joined/7/requirements/9/items/12",
    );
  }
  assert.equal(
    notificationHref({
      ...item,
      target_type: "test_design_comment",
      context: { design_id: 5, subject_type: "test_item", subject_id: "abc" },
    }),
    "/projects/joined/7/test-designs/5?item=abc",
  );
});

test("deleted, forbidden, and incomplete targets cannot become links", () => {
  for (const target_status of ["deleted", "forbidden"])
    assert.equal(notificationHref({ ...item, target_status }), null);
  assert.equal(notificationHref({ ...item, project_id: null }), null);
  assert.equal(notificationHref({ ...item, target_type: "requirement" }), null);
});

test("event text uses immutable snapshots and distinguishes requirement ownership", () => {
  assert.equal(
    notificationMessage(item),
    "山田さんがあなたを「ログイン」の担当者に設定しました",
  );
  assert.match(
    notificationMessage({ ...item, target_type: "requirement" }),
    /オーナー/,
  );
  assert.match(
    notificationMessage({ ...item, type: "mentioned" }),
    /コメントであなたをメンション/,
  );
});

test("relative times and groups handle the previous day and year boundary", () => {
  const now = new Date(2026, 0, 1, 12);
  const localTime = (year, month, day, hour, minute = 0) =>
    new Date(year, month - 1, day, hour, minute).toISOString();
  assert.equal(formatRelativeDate(localTime(2026, 1, 1, 11, 55), now), "5分前");
  assert.equal(formatRelativeDate(localTime(2026, 1, 1, 10), now), "2時間前");
  assert.equal(formatRelativeDate(localTime(2025, 12, 31, 0), now), "昨日");
  assert.equal(formatRelativeDate(localTime(2026, 1, 1, 13), now), "たった今");
  assert.equal(notificationDateGroup(localTime(2026, 1, 1, 10), now), "今日");
  assert.equal(notificationDateGroup(localTime(2025, 12, 31, 10), now), "昨日");
});
