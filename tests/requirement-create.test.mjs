import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { getDuplicatedRequirementFormValues, requirementCreateScope } =
  loadTypeScript(
    new URL(
      "../features/requirements/constants/requirement-form.ts",
      import.meta.url,
    ),
  );

test("legacy create drafts remain reachable while each duplicate has its own source and destination", () => {
  const create = requirementCreateScope(11, 22);
  assert.equal(create, "requirements:items:create:11:22");
  assert.equal(requirementCreateScope(11, 22, null), create);
  const scope = requirementCreateScope(11, 22, 33);
  assert.equal(scope, requirementCreateScope(11, 22, 33));
  assert.equal(
    new Set([
      create,
      scope,
      requirementCreateScope(11, 22, 34),
      requirementCreateScope(11, 23, 33),
      requirementCreateScope(12, 22, 33),
    ]).size,
    5,
  );
});

test("a duplicated requirement starts a fresh draft without identity, approval or history", () => {
  const source = {
    id: 7,
    document_id: 12,
    section_id: 3,
    requirement_code: "REQ-001",
    title: "申請",
    requirement_type: "functional",
    priority: "must",
    description: "本文",
    status: "approved",
    approved_by: 8,
    approved_at: "2026-01-01T00:00:00Z",
    version: 4,
    changeSummary: "変更",
    reason: "理由",
  };
  const copy = getDuplicatedRequirementFormValues(Object.freeze(source));
  assert.equal(copy.title, "申請 のコピー");
  assert.equal(copy.sectionId, "3");
  assert.equal(copy.description, "本文");
  assert.equal(copy.status, "draft");
  for (const key of [
    "requirementCode",
    "approvedBy",
    "approvedAt",
    "changeSummary",
    "reason",
  ])
    assert.equal(copy[key], "");
  for (const key of [
    "id",
    "version",
    "document_id",
    "approved_by",
    "approved_at",
  ])
    assert(!Object.hasOwn(copy, key));
});
