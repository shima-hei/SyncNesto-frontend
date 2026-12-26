import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { ApiError } = loadTypeScript(
  new URL("../lib/api/error.ts", import.meta.url),
);
const { mergeManagementValues, transientManagementError } = loadTypeScript(
  new URL("../lib/management-form.ts", import.meta.url),
);
const { managementHref, managementReturn } = loadTypeScript(
  new URL("../lib/navigation/management-return.ts", import.meta.url),
);

test("管理画面の競合では編集していない権限やレビュー条件を最新のまま保持する", () => {
  const initial = {
    name: "旧",
    isSystemAdmin: true,
    requirementReviewRequired: false,
  };
  const local = { ...initial, name: "自分" };
  const other = {
    name: "別の人",
    isSystemAdmin: false,
    requirementReviewRequired: true,
  };
  const result = mergeManagementValues(initial, local, other);
  assert.deepEqual(result.merged, { ...other, name: "自分" });
  assert.deepEqual(result.carried, [
    "isSystemAdmin",
    "requirementReviewRequired",
  ]);
  assert.equal(local.isSystemAdmin, true);
  assert.equal(initial.requirementReviewRequired, false);
});
test("管理画面での明示的な解除、空欄は未変更として扱わない", () => {
  const initial = { department: "開発", isActive: true };
  const local = { department: "", isActive: false };
  assert.deepEqual(
    mergeManagementValues(initial, local, { ...initial, department: "運営" }),
    { merged: local, carried: [] },
  );
});
test("管理画面は同じ一覧の条件だけを保持し、組織や遷移先を混同しない", () => {
  const list = "/system/tenants/3",
    href = "/system/users/1?fromTenant=3";
  const original = list + "?q=%E7%94%B0&page=4&status=active";
  const target = new URL(
    managementHref(
      href,
      list,
      managementReturn(original + "&extra=a&returnTo=any", list),
    ),
    "https://syncnesto.invalid",
  );
  assert.equal(target.searchParams.get("fromTenant"), "3");
  assert.equal(target.searchParams.get("returnTo"), original);
  for (const invalid of [
    "/system/tenants/4",
    "/projects/management",
    "//example.invalid/system/tenants/3",
    "https://example.invalid/system/tenants/3?q=abc",
  ]) {
    assert.equal(managementReturn(invalid, list), list);
  }
  assert.equal(managementHref(href, list, list), href);
});

test("管理詳細で再取得が失敗したときの一時障害と閲覧拒否を区別する", () => {
  for (const status of [401, 403, 404, 410, 422, 408, 500, 503]) {
    assert.equal(
      transientManagementError(new ApiError({ status, message: "" })),
      status === 408 || status >= 500,
    );
  }
  assert.ok(transientManagementError(new TypeError("fetch failed")));
  assert.equal(transientManagementError(new Error()), false);
});
