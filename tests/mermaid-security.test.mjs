import assert from "node:assert/strict";
import { test } from "node:test";
import mermaid from "mermaid";

// 描画結果は画面へそのまま埋め込むため、画面と同じ設定で出力を確認する。
mermaid.initialize({ startOnLoad: false, securityLevel: "strict" });

test("日本語の図を描画し、構文の誤りは例外にする", async () => {
  const { svg } = await mermaid.render(
    "flow",
    "flowchart TD\n  A[開始] -->|承認| B[処理]",
  );
  assert.match(svg, /^<svg\b/);
  for (const label of ["開始", "承認", "処理"]) assert.ok(svg.includes(label));
  await assert.rejects(
    mermaid.render("broken", "flowchart TD\n  A[開始 --> B"),
  );
});

for (const [name, chart] of [
  ["危険なリンク", 'flowchart LR\n  A --> B\n  click A "javascript:alert(1)"'],
  ["ラベル内のHTML", 'flowchart LR\n  A["<img src=x onerror=alert(1)>"] --> B'],
  [
    "図の中からの設定変更",
    '%%{init: {"securityLevel": "loose", "htmlLabels": true, "themeCSS": "</style><script>alert(1)</script>"}}%%\nflowchart LR\n  A["<script>alert(1)</script>"] --> B\n  click A call alert(1)',
  ],
]) {
  test(`${name}は実行できる要素や属性として出力しない`, async () => {
    const { svg } = await mermaid.render("unsafe", chart);
    assert.doesNotMatch(svg, /<(?:script|img|foreignObject|iframe)\b/i);
    assert.doesNotMatch(svg, /<[^>]*\s(?:on\w+\s*=|\S*href="javascript:)/i);
  });
}
