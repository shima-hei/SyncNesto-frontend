import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { safeReturn } = loadTypeScript(
  new URL(
    "../features/requirement-verifications/lib/verification-sort.ts",
    import.meta.url,
  ),
);
const plan =
  "/projects/joined/7/requirement-verifications/580433b3-8d4f-45ff-a438-8c29937781b6";
const row = "f67d4f6a-6c00-441b-a3ad-509a058442c1";

test("テストから確認表への戻り先は案件、確認項目と表ごとの並べ替え条件を区別する", () => {
  const link =
    plan +
    "?row=" +
    row +
    "&candidateSort=state_asc&evidenceSort=actor_desc&unexpected=other";
  const result = new URL(safeReturn(link, 7), "https://syncnesto.invalid");
  assert.equal(result.pathname, plan);
  assert.deepEqual(Object.fromEntries(result.searchParams), {
    from: "/projects/joined/7",
    row,
    candidateSort: "state_asc",
    evidenceSort: "actor_desc",
  });
  assert.equal(safeReturn(link, 9), null);
  assert.equal(safeReturn("https://elsewhere.invalid" + link, 7), null);
  const invalid = safeReturn(
    plan + "?candidateSort=actor_asc&evidenceSort=status_other",
    7,
  );
  assert.equal(invalid, safeReturn(plan, 7));
});
