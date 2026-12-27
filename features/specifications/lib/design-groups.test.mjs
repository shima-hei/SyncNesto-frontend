import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "../../../tests/load-typescript.mjs";

const { indexDesignGroups, noGroup } = loadTypeScript(
  new URL("./design-groups.ts", import.meta.url),
);

test("親子と兄弟に重複所属しても親配下では1件と数え、直属の一覧を保つ", () => {
  const groups = [
    { id: "parent" },
    { id: "a", parent_id: "parent" },
    { id: "b", parent_id: "parent" },
    { id: "empty" },
  ];
  const shared = { id: 1, group_ids: ["a", "parent", "b"] };
  const leaf = { id: 2, group_ids: ["b", "a"] };
  const free = { id: 3, group_ids: [] };
  const mapped = indexDesignGroups(groups, [shared, leaf, free]);
  assert.deepEqual(mapped.get("parent"), { total: 2, direct: [shared] });
  for (const id of ["a", "b"])
    assert.deepEqual(mapped.get(id), { total: 2, direct: [shared, leaf] });
  assert.equal(mapped.has("empty"), false);
  assert.deepEqual(mapped.get(noGroup), { total: 1, direct: [free] });
});

test("循環した所属情報でも集計を終え、祖先を直属に加えない", () => {
  const groups = [
    { id: "a", parent_id: "b" },
    { id: "b", parent_id: "a" },
  ];
  const node = { id: 1, group_ids: ["b"] };
  const mapped = indexDesignGroups(groups, [node]);
  assert.deepEqual(mapped.get("a"), { total: 1, direct: [] });
  assert.deepEqual(mapped.get("b"), { total: 1, direct: [node] });
});
