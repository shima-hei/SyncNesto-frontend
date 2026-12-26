import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { compareGridChange } = loadTypeScript(
  new URL("../lib/tables/grid-conflict.ts", import.meta.url),
);
const row = { id: 20, version: 3, name: "開始時", project_id: 8 };
const latest = { ...row, version: 4, name: "他の利用者", body: "対象外の本文" };
const input = { title: "手元の名前" };

test("設計書名の比較には編集列と版だけを残す", () => {
  assert.deepEqual(compareGridChange(row, input, latest), {
    id: 20,
    beforeVersion: 3,
    latestVersion: 4,
    fields: [
      {
        label: "名前",
        before: "開始時",
        input: "手元の名前",
        latest: "他の利用者",
      },
    ],
  });
});
test("別の行や案件、取得できない版では入力を残して最新値を伏せる", () => {
  for (const current of [
    undefined,
    null,
    { ...latest, id: 8 },
    { ...latest, project_id: 9 },
    { ...latest, project_id: undefined },
    { ...latest, version: 3 },
    { ...latest, version: 2.5 },
  ]) {
    const result = compareGridChange(row, input, current);
    assert.equal(result.fields[0].latest, undefined);
    assert.equal(result.fields[0].input, input.title);
    assert.equal(result.latestVersion, undefined);
  }
});
test("要件では貼り付けた優先度だけを比較し、別の定義書から値を混ぜない", () => {
  const item = {
    id: 12,
    document_id: 13,
    version: 6,
    title: "要件名",
    priority: "must",
  };
  const newer = { ...item, version: 7, priority: "could" };
  const priority = (value) => value.toUpperCase();
  const check = (x) =>
    compareGridChange(item, { priority: "should" }, x, priority).fields;
  assert.deepEqual(check(newer), [
    { label: "優先度", before: "MUST", input: "SHOULD", latest: "COULD" },
  ]);
  assert.equal(check({ ...newer, document_id: 14 })[0].latest, undefined);
});
