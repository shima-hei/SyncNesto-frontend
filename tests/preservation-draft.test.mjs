import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { changePreservationDraft, confirmPreservation, finishPreservation } =
  loadTypeScript(
    new URL(
      "../features/artifact-releases/lib/preservation-draft.ts",
      import.meta.url,
    ),
  );

test("添付の検索と選択は固定版ごとに保持し、遅れて届く別版の完了で消さない", () => {
  const choices = [{ document_id: 7, attachment_id: 12 }];
  const initial = changePreservationDraft(new Map(), "a", (current) => ({
    ...current,
    search: "資料A",
    choices,
  }));
  const checked = changePreservationDraft(initial, "a", (current) =>
    confirmPreservation(current, choices, { value: {}, requestId: "r1" }),
  );
  const second = changePreservationDraft(checked, "b", (current) => {
    assert.deepEqual(current.choices, []);
    assert.equal(current.search, "");
    return {
      ...current,
      search: "資料B",
      documentPage: 3,
      choices: [{ document_id: 8, attachment_id: 23 }],
    };
  });
  const done = changePreservationDraft(second, "a", (current) =>
    finishPreservation(current, "r1"),
  );
  assert.equal(done.get("a").search, "資料A");
  assert.deepEqual(done.get("a").choices, []);
  assert.equal(done.get("a").confirmed, null);
  assert.equal(done.get("b"), second.get("b"));
  assert.equal(initial.get("a").choices, choices);
});
test("添付選択を変更した後の古いプレビューと準備完了を適用しない", () => {
  const previous = [{ document_id: 7, attachment_id: 12 }];
  const current = changePreservationDraft(new Map(), "a", (draft) => ({
    ...draft,
    choices: [...previous, { document_id: 8, attachment_id: 13 }],
    confirmed: { value: {}, requestId: "new" },
  }));
  assert.equal(
    changePreservationDraft(current, "a", (draft) =>
      confirmPreservation(draft, previous, { value: {}, requestId: "old" }),
    ),
    current,
  );
  assert.equal(
    changePreservationDraft(current, "a", (draft) =>
      finishPreservation(draft, "old"),
    ),
    current,
  );
});
