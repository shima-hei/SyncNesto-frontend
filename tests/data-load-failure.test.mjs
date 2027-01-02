import assert from "node:assert/strict";
import test from "node:test";
import { loadTypeScript } from "./load-typescript.mjs";

const { ApiError } = loadTypeScript(
  new URL("../lib/api/error.ts", import.meta.url),
);
const { dataLoadFailure, getApiErrorMessage } = loadTypeScript(
  new URL("../lib/messages/api-error-message.ts", import.meta.url),
);
const read = (status, code) =>
  dataLoadFailure(
    "固定内容",
    new ApiError({
      status,
      code,
      message: "内部の詳細",
    }),
  );

test("閲覧拒否、対象不明、追加認証では同じ要求を再試行させず、生の応答を出さない", () => {
  assert.deepEqual(read(403, "FORBIDDEN"), {
    message: "固定内容を閲覧する権限がありません。",
    canRetry: false,
  });
  assert.deepEqual(read(404, "NOT_FOUND"), {
    message: "固定内容が見つからないか、閲覧できません。",
    canRetry: false,
  });
  const mfa = read(403, "MFA_REQUIRED");
  assert.match(mfa.message, /追加認証/);
  assert.equal(mfa.canRetry, false);
  assert.match(read(403, "CSRF_TOKEN_INVALID").message, /認証情報/);
  assert.equal(read(401, "UNAUTHORIZED").canRetry, false);
});

test("一時的な障害と通信エラーでは取得だけを再試行できる", () => {
  const retry = read(503, "UNAVAILABLE");
  assert.equal(retry.canRetry, true);
  assert.match(retry.message, /固定内容を取得できません/);
  assert.deepEqual(dataLoadFailure("固定内容", new TypeError()), retry);
});

test("見本のCSSの誤りだけは、サーバーが示した直す場所をそのまま出す", () => {
  const message = (code) =>
    getApiErrorMessage(
      new ApiError({ status: 400, code, message: "「一覧」の3行目：@import" }),
    );
  assert.equal(
    message("SPECIFICATION_MOCKUP_CSS_INVALID"),
    "「一覧」の3行目：@import",
  );
  assert.equal(message("BAD_REQUEST"), "リクエスト内容を確認してください。");
});
