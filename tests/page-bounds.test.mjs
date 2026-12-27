import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { boundedPage } = loadTypeScript(
  new URL("../lib/navigation/page-bounds.ts", import.meta.url),
);

test("ページ復帰は総件数が未取得の間は待ち、0件の確定後に先頭へ戻す", () => {
  assert.equal(boundedPage(3, undefined, 50), 3);
  assert.equal(boundedPage(3, 0, 50), 1);
});
test("最終ページの削除と端数を区別し、有効な先頭・中間ページは保持する", () => {
  assert.equal(boundedPage(3, 100, 50), 2);
  assert.equal(boundedPage(3, 101, 50), 3);
  assert.equal(boundedPage(99, 28, 20), 2);
  assert.equal(boundedPage(2, 51, 15), 2);
  assert.equal(boundedPage(1, 51, 15), 1);
});
