import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { renameInput, matchesRenameResult, compareRenames } = loadTypeScript(
  new URL("../features/test-designs/lib/title-batch.ts", import.meta.url),
);
const changes = [8, 3, 9].map((id) =>
  renameInput({
    row: { id, project_id: 4, version: 5, name: "以前", description: "対象外" },
    values: { title: "改訂" + id },
  }),
);
const saved = changes.map((row) => ({ ...row, version: 6 }));
const summary = saved.map((row) => ({ ...row, project_id: 4 }));

test("設計の本文を送らず、表示順と名称・版が一致する先頭の行だけを確定する", () => {
  assert.deepEqual(changes[0], { id: 8, version: 5, name: "改訂8" });
  const valid = (r) => matchesRenameResult(4, changes, r);
  const all = { project_id: 4, saved };
  assert.ok(valid(all));
  const part = {
    ...all,
    saved: saved.slice(0, 1),
    failed: { id: 3, code: "VERSION_CONFLICT" },
  };
  assert.ok(valid(part));
  for (const invalid of [
    { ...all, project_id: 7 },
    { ...all, saved: [...saved].reverse() },
    { ...all, saved: changes },
    { ...all, saved: saved.map((row) => ({ ...row, name: "別の名前" })) },
    { ...all, failed: part.failed },
    { ...part, failed: null },
    { ...part, failed: { ...part.failed, id: 9 } },
  ])
    assert.equal(valid(invalid), false);
});

test("応答喪失後は組織配下の案件と全IDを照合し、同名でも後続の版を完了扱いしない", () => {
  const check = (rows) => compareRenames(4, changes, rows);
  assert.equal(check(summary.slice(1)), undefined);
  assert.equal(
    check(summary.map((row) => ({ ...row, project_id: 5 }))),
    undefined,
  );
  assert.equal(
    check(summary.map((row) => ({ ...row, version: 4 }))),
    undefined,
  );
  assert.equal(
    check([
      { ...summary[2], version: 7 },
      summary[0],
      { ...summary[1], version: 5, name: "以前" },
    ]),
    "名称と版が一致 1件（#8） · 変更前と同じ版 1件（#3） · 別の更新あり 1件（#9）",
  );
});
