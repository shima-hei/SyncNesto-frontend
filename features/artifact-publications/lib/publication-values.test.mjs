import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "../../../tests/load-typescript.mjs";

const { publicationText, publicationValue } = loadTypeScript(
  new URL("./publication-values.ts", import.meta.url),
);

test("顧客に見せる固定版は、選択肢の値を種類ごとの日本語名にする", () => {
  const shown = [
    ["requirement_document", "status", "draft", "下書き"],
    ["requirement", "status", "on_hold", "保留"],
    ["specification", "status", "in_review", "レビュー待ち"],
    ["specification", "kind", "screen", "画面設計"],
    ["requirement", "priority", "must", "必須"],
    ["requirement", "priority", "high", "高"],
    ["requirement", "requirement_type", "functional", "機能要件"],
    ["section", "section_type", "open_issue", "未決事項"],
  ];
  for (const [kind, key, value, expected] of shown)
    assert.equal(publicationValue(kind, key, value), expected);
});

test("本文が選択肢と同じ文字でも変えず、未知の値も失わない", () => {
  assert.equal(publicationValue("section", "content", "draft"), "draft");
  assert.equal(publicationValue("requirement", "category", "must"), "must");
  assert.equal(publicationValue("requirement", "priority", "P1"), "P1");
  assert.equal(publicationValue("section", "sort_order", 10), 10);
});

test("本文全体の確認では、全項目を日本語の項目名で残す", () => {
  const text = publicationText(
    "requirement",
    { title: "在庫", priority: "must", source: null, future: "x" },
    { title: "タイトル", priority: "優先度", source: "情報源" },
  );
  assert.equal(
    text,
    "タイトル：在庫\n\n優先度：必須\n\n情報源：記載なし\n\nfuture：x",
  );
});
