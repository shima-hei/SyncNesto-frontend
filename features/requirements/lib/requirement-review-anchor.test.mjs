import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const { outputText } = ts.transpileModule(
  readFileSync(
    new URL("./requirement-review-anchor.ts", import.meta.url),
    "utf8",
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2020,
    },
  },
);
const { evaluateRequirementReviewAnchor, getDocumentCommentMarks } =
  await import(
    `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
  );

const anchor = {
  scope: "section_requirements_review",
  source_view: "requirement_document_overview_tab",
  field: "description",
  quote: "対象\n本文",
  quote_start: 2,
  offset_unit: "unicode_code_point",
  target_version: 3,
};

test("MCPの引用位置は絵文字と改行を含む元の文字列で判定する", () => {
  assert.equal(
    evaluateRequirementReviewAnchor(anchor, "😀 対象\n本文", 3),
    "current",
  );
  assert.equal(
    evaluateRequirementReviewAnchor(anchor, "😀 対象\n本文", 4),
    "changed",
  );
});

test("引用が移動・削除された指摘を有効な位置として扱わない", () => {
  assert.equal(
    evaluateRequirementReviewAnchor(anchor, "追記😀 対象\n本文", 4),
    "moved",
  );
  assert.equal(
    evaluateRequirementReviewAnchor(anchor, "😀 別の本文", 4),
    "missing",
  );
});

test("既存UIのUTF-16・空白正規化された引用も維持する", () => {
  assert.equal(
    evaluateRequirementReviewAnchor(
      {
        scope: anchor.scope,
        source_view: anchor.source_view,
        field: "description",
        quote: "対象 本文",
        start_offset: 3,
        end_offset: 8,
        requirement_version: 3,
      },
      "😀 対象\n本文",
      3,
    ),
    "current",
  );
});

test("marks only unresolved root comments quoted from this document", () => {
  const preview = {
    scope: "document_preview",
    source_view: "requirement_document_overview_tab",
    preview_target_type: "section",
    preview_target_id: 7,
    section_id: 7,
    document_id: 3,
    field: "section",
    quote: "対象の文章",
  };
  const comment = (id, values = {}) => ({
    id,
    is_resolved: false,
    parent_comment_id: null,
    target_anchor: preview,
    ...values,
  });
  const marks = getDocumentCommentMarks(
    [
      comment(1),
      comment(2, { is_resolved: true }),
      comment(3, { parent_comment_id: 1 }),
      comment(4, { target_anchor: null }),
      comment(5, { target_anchor: { ...preview, document_id: 4 } }),
      comment(6, { target_anchor: { ...preview, scope: "section_review" } }),
      comment(7, { target_anchor: { ...preview, document_id: undefined } }),
      comment(8, { target_anchor: { ...preview, quote: "" } }),
    ],
    3,
  );
  assert.deepEqual(
    marks.map(({ commentId, anchorKey }) => [commentId, anchorKey]),
    [
      [1, "document_preview:section:7:7:none:section"],
      [7, "document_preview:section:7:7:none:section"],
    ],
  );
});
