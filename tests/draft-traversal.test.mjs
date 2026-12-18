import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { draftTraversal } = loadTypeScript(
  new URL(
    "../components/shared/navigation/draft-traversal.ts",
    import.meta.url,
  ),
);
const current = new URL("https://example.test/document?version=2#title");
const approval = {};
const destination = {
  key: "previous",
  sameDocument: true,
  url: "https://example.test/list?page=2#row",
};

function target(change = {}) {
  return draftTraversal(
    { navigationType: "traverse", cancelable: true, destination, ...change },
    current,
    approval,
  );
}

test("未保存の履歴移動は元の項目を保持し、確認した移動だけを通す", () => {
  assert.deepEqual(target(), {
    url: new URL(destination.url),
    entryKey: destination.key,
  });
  assert.equal(target({ info: approval }), undefined);
  assert.deepEqual(
    draftTraversal(
      { navigationType: "traverse", cancelable: true, destination },
      current,
    ),
    target(),
  );
  assert.ok(target({ info: {} }));
  assert.ok(
    target({
      destination: { ...destination, url: new URL("?version=1", current).href },
    }),
  );
});

test("目次、別文書の読込、取消不能と他の処理で取消済みの移動には介入しない", () => {
  for (const event of [
    { destination: { ...destination, url: new URL("#body", current).href } },
    { destination: { ...destination, sameDocument: false } },
    { destination: { ...destination, key: "" } },
    { cancelable: false },
    { defaultPrevented: true },
    { navigationType: "replace" },
    { navigationType: "push" },
  ]) {
    assert.equal(target(event), undefined);
  }
});
