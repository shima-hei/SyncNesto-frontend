import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { escapeCsvValue, exportGanttPdf } = loadTypeScript(
  new URL("../features/tasks/lib/gantt-export.ts", import.meta.url),
);

test("CSVは数式になる先頭文字を文字列として出力する", () => {
  for (const value of ["=1+1", "+1", "-1", "@SUM(A1)", " =1", "＝1"])
    assert.equal(escapeCsvValue(value), `'${value}`);
  assert.equal(escapeCsvValue('=A,"b"'), `"'=A,""b"""`);
  assert.equal(escapeCsvValue("a\rb"), '"a\rb"');
  for (const value of ["", "設計", "2026-12-26", "A-1", "a=b"])
    assert.equal(escapeCsvValue(value), value);
});

test("PDF出力は印刷用の窓へ書き込み、開けない場合はfalseを返す", () => {
  const previous = globalThis.window;
  const calls = [];
  const gantt = {
    tasks: [{ task_code: "T-1", title: "<b>設計</b>" }],
    milestones: [],
    dependencies: [],
  };
  const popup = {
    opener: {},
    document: {
      write: (html) => calls.push(html),
      close: () => calls.push("close"),
    },
    focus: () => calls.push("focus"),
    print: () => calls.push("print"),
  };
  try {
    // noopenerの指定時は、ブラウザと同じくnullを返す。
    globalThis.window = {
      open: (_url, _target, features = "") =>
        features.includes("noopener") ? null : popup,
    };
    assert.equal(exportGanttPdf(gantt, "day"), true);
    assert.equal(popup.opener, null);
    assert.match(calls[0], /&lt;b&gt;設計&lt;\/b&gt;/);
    assert.deepEqual(calls.slice(1), ["close", "focus", "print"]);
    globalThis.window = { open: () => null };
    assert.equal(exportGanttPdf(gantt, "day"), false);
  } finally {
    globalThis.window = previous;
  }
});
