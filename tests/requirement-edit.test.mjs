import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const {
  requirementDraft,
  compareRequirementEdit,
  requirementChanges,
  hasRequirementChanges,
} = loadTypeScript(
  new URL("../features/requirements/lib/requirement-edit.ts", import.meta.url),
);

const initial = {
  title: "初期値",
  description: "更新前",
  status: "draft",
  ownerId: "3",
  requirementCode: "R-1",
};

test("omit untouched datetime controls and preserve explicit nulls and history notes", () => {
  const base = {
    version: 3,
    approved_at: "2026-01-01T09:30",
    title: "a",
    owner_id: 5,
  };
  const next = { ...base, owner_id: null, reason: "担当を解除" };
  const patch = requirementChanges(base, next);
  assert.deepEqual(patch, { version: 3, owner_id: null, reason: next.reason });
  assert(hasRequirementChanges(patch));
  assert(!hasRequirementChanges(requirementChanges(base, { ...base })));
  assert.equal(next.approved_at, base.approved_at);
});

test("only edited fields have baselines, create drafts retain their old shape", () => {
  const local = { ...initial, title: "自分" };
  assert.equal(requirementDraft(initial, local), local);
  const draft = requirementDraft(initial, local, 7);
  assert.deepEqual(draft.sourceValues, { title: initial.title });
  assert.equal(draft.sourceVersion, 7);
  assert.deepEqual(requirementDraft(initial, initial, 7).sourceValues, {});
  const current = {
    ...initial,
    description: "別端末",
    status: "approved",
    ownerId: "",
  };
  assert.deepEqual(compareRequirementEdit(current, draft), {
    local: { ...current, title: local.title },
    fields: [],
  });
});

test("retry compares only divergent edits against each new revision, keeping deliberate clears", () => {
  const local = { ...initial, title: "自分", description: "", ownerId: "5" };
  const draft = requirementDraft(initial, local, 1);
  const current = { ...initial, title: "同僚", ownerId: "5", status: "review" };
  const first = compareRequirementEdit(current, draft);
  assert.equal(first.local.description, "");
  assert.deepEqual(
    first.fields.map(({ key }) => key),
    ["title"],
  );
  const next = {
    ...current,
    title: local.title,
    description: "追加",
    status: "approved",
  };
  const second = compareRequirementEdit(next, draft);
  assert.equal(second.local.status, "approved");
  assert.deepEqual(second.fields, [
    {
      key: "description",
      originalValue: initial.description,
      localValue: "",
      currentValue: next.description,
    },
  ]);
});

test("legacy and invalid baselines require choices without copying unknown or read-only fields", () => {
  const current = {
    ...initial,
    title: "最新",
    description: "変更",
    projectGoal: "維持",
  };
  for (const sourceVersion of [undefined, -1, 0, "2", 1.5]) {
    const draft = {
      ...initial,
      requirementCode: "古い",
      extra: "test",
      sourceVersion,
      sourceValues: {},
    };
    const { local, fields } = compareRequirementEdit(current, draft);
    assert.deepEqual(
      fields.map(({ key }) => key),
      ["title", "description"],
    );
    assert(fields.every(({ originalValue }) => originalValue === undefined));
    assert.deepEqual(local, { ...initial, projectGoal: current.projectGoal });
  }
});
