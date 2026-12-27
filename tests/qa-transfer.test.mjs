import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

function load(path) {
  const source = ts.transpileModule(
    fs.readFileSync(new URL(path, import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText;
  const loaded = { exports: {} };
  new Function("module", "exports", "require", source)(
    loaded,
    loaded.exports,
    () => ({}),
  );
  return loaded.exports;
}

const { decodeQaCsv, qaExportFilename, qaImportPlan } = load(
  "../features/qa/lib/qa-transfer.ts",
);

test("CSVはUTF-8（BOM付き）を優先し、読めなければShift_JISとして読む", () => {
  const utf8 = new TextEncoder().encode("\ufeff件名\n質問🙂");
  assert.equal(decodeQaCsv(utf8.buffer), "件名\n質問🙂");
  // 「件名」をShift_JISで表したバイト列。
  const sjis = new Uint8Array([0x8c, 0x8f, 0x96, 0xbc, 0x0a, 0x41]);
  assert.equal(decodeQaCsv(sjis.buffer), "件名\nA");
});

test("出力ファイル名は日付付きで、ファイル名に使えない文字を除く", () => {
  const day = new Date(2026, 0, 5);
  assert.equal(qaExportFilename("3", "xlsx", day), "qa-3-20260105.xlsx");
  assert.equal(qaExportFilename("", "csv", day), "qa-20260105.csv");
  assert.equal(qaExportFilename("A/B 案件", "csv", day), "qa-A-B-20260105.csv");
});

test("誤りのある行があれば誤りのない行だけ、なければ全件か0件で登録する", () => {
  assert.deepEqual(qaImportPlan(3, 2), { canCommit: true, onError: "skip" });
  assert.deepEqual(qaImportPlan(3, 0), { canCommit: true, onError: "abort" });
  assert.deepEqual(qaImportPlan(0, 2), { canCommit: false, onError: "abort" });
});
