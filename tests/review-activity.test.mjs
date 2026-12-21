import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScript } from "./load-typescript.mjs";
const { reviewActivity } = loadTypeScript(
  new URL("../features/specifications/lib/review-activity.ts", import.meta.url),
);
const date = (n) => new Date(1700000000000 + n).toISOString();
const comment = (id, parent_id = null, is_resolved = parent_id !== null) => ({
  id,
  parent_id,
  is_resolved,
  created_at: date(id),
});
const timeline = (a) =>
  a.entries.map((item) => item.comment?.id ?? "v" + item.revision.number);

test("すべては返信を投稿日時で版と並べ、コメントは親の下に集める", () => {
  const comments = [
    comment(1),
    comment(2, null, true),
    comment(4, 1),
    comment(5),
    comment(6, 1),
    comment(7, 2),
  ];
  const revisions = [{ number: 1, created_at: date(3) }];
  const all = reviewActivity(comments, revisions, true);
  assert.deepEqual(timeline(all), [7, 6, 5, 4, "v1", 2, 1]);
  assert.equal(all.entries[0].parent.id, 2);
  assert.deepEqual(all.entries.at(-1).replies, []);
  assert.equal(all.unresolved, 2);
  assert.equal(all.resolved, 1);
  assert.deepEqual(timeline(reviewActivity(comments, revisions, false)), [
    6,
    5,
    4,
    "v1",
    1,
  ]);
  const grouped = reviewActivity(comments, undefined, false);
  assert.deepEqual(timeline(grouped), [1, 5]);
  assert.deepEqual(
    grouped.entries[0].replies.map((x) => x.id),
    [6, 4],
  );
});

test("2ページ目の返信を親と照合し、範囲外の親や同時刻を区別する", () => {
  const comments = Array.from({ length: 100 }, (_, i) => comment(i + 1));
  const page = [
    ...comments,
    comment(101, 1),
    { ...comment(102, 1), created_at: date(101) },
    comment(103, 999),
  ];
  const entries = reviewActivity(page, [], true);
  assert.equal(entries.entries.length, 102);
  assert.deepEqual(timeline(entries).slice(0, 3), [102, 101, 100]);
  assert.equal(entries.entries[0].parent.id, 1);
  assert.equal(entries.unresolved, 100);
});
