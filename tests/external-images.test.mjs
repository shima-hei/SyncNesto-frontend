import { test } from "node:test";
import assert from "node:assert/strict";
import {
  externalImageHost,
  mayLoadExternalImage,
} from "../lib/external-images.ts";

test("外部画像の設置元だけを取り出す", () => {
  assert.equal(externalImageHost("https://img.example/a.png"), "img.example");
  assert.equal(externalImageHost("/files/1"), null);
});

test("図の外部画像は、分けて書いた指定も確認の対象にする", () => {
  for (const chart of [
    "flowchart LR\n  A[\"<img src='https://img.example/a.png'>\"]",
    'flowchart LR\n  A@{ img: "//img.example/a.png" }',
    "flowchart LR\n  A[\"<img src='https&colon;&sol;&sol;img.example'>\"]",
    "flowchart LR\n  A[\"<img src='ht\ntps:\n//img.example'>\"]",
  ])
    assert.equal(mayLoadExternalImage(chart), true, chart);
});

test("外部画像のない図とクリック時のリンクは、そのまま表示する", () => {
  for (const chart of [
    "flowchart LR\n  A[受付] --> B{確認}",
    'flowchart LR\n  A --> B\n  click A "https://example.com" _blank',
    "sequenceDiagram\n  A->>B: 1行目\\n2行目",
  ])
    assert.equal(mayLoadExternalImage(chart), false, chart);
});
