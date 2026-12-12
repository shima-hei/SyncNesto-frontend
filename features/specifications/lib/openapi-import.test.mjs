import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "../../../tests/load-typescript.mjs";
const { importSelections } = loadTypeScript(
  new URL("./openapi-import.ts", import.meta.url),
);

test("OpenAPIの再確認では除外した操作を選ばず、更新対象に最新の版を使う", () => {
  const changes = [
    { key: "GET /catalog", action: "edit", version: 3 },
    { key: "POST /catalog", action: "add" },
    { key: "GET /account", action: "same", version: 2 },
    { key: "GET /history", action: "retain", version: 1 },
  ];
  assert.deepEqual(importSelections(changes, new Set()), {
    "GET /catalog": 3,
    "POST /catalog": 0,
  });
  const excluded = new Set(["POST /catalog"]);
  const refreshed = [{ ...changes[0], version: 4 }, ...changes.slice(1)];
  assert.deepEqual(importSelections(refreshed, excluded), {
    "GET /catalog": 4,
  });
  assert.deepEqual(
    importSelections(
      [{ ...refreshed[0], action: "same" }, ...refreshed.slice(1)],
      excluded,
    ),
    {},
  );
});
