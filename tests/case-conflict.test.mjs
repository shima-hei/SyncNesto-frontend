import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { compareCaseResults, isNewerCase } = loadTypeScript(
  new URL("../features/test-designs/lib/case-conflict.ts", import.meta.url),
);
const before = {
  design_id: 5,
  id: "case-1",
  version: 2,
  status: "not_run",
  notes: "前回",
};
const input = {
  version: 2,
  status: "failed",
  actual_result: "手元\n改行",
  notes: "",
};
const latest = {
  ...before,
  version: 4,
  status: "blocked",
  actual_result: "別端末",
  notes: "要確認",
};

test("ケースの保存競合で状態・結果・備考を編集開始時、入力、最新の順で比較する", () => {
  assert.deepEqual(compareCaseResults({ before, input, latest }), {
    beforeVersion: 2,
    latestVersion: 4,
    fields: [
      { label: "実行状態", before: "未実行", input: "失敗", latest: "保留" },
      {
        label: "実際の結果",
        before: "記録なし",
        input: "手元\n改行",
        latest: "別端末",
      },
      {
        label: "ケースの備考",
        before: "前回",
        input: "記録なし",
        latest: "要確認",
      },
    ],
  });
});

test("別のケース、別設計書、旧版、判別不能な状態や入力版を取り違えない", () => {
  for (const change of [
    { id: "case-2" },
    { design_id: 6 },
    { version: 2 },
    { version: 1 },
    { version: 2.5 },
    { status: "constructor" },
  ]) {
    const other = { ...latest, ...change };
    assert.equal(isNewerCase(before, other), false);
    assert.equal(
      compareCaseResults({ before, input, latest: other }),
      undefined,
    );
  }
  assert.equal(
    compareCaseResults({ before, input: { ...input, version: 1 }, latest }),
    undefined,
  );
  assert.equal(compareCaseResults({ before, latest }), undefined);
});
